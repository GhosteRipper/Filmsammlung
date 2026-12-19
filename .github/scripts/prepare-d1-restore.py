#!/usr/bin/env python3
"""
prepare-d1-restore.py

Prepares a D1 SQL dump for restore by dynamically discovering existing
database objects (tables, views, indexes, triggers) from both a sqlite_master
query and the backup dump itself, then prepending safe DROP statements
with foreign keys temporarily disabled.

This avoids SQLite error "table ... already exists" and handles arbitrary
schemas without requiring hardcoded table lists.
"""

import argparse
import json
import os
import re
import sys

def parse_args():
    parser = argparse.ArgumentParser(description="Prepare D1 restore SQL with safe dynamic drops.")
    parser.add_argument("--schema-json", default=os.environ.get("SCHEMA_JSON", ""),
                        help="Path to JSON file output from sqlite_master query.")
    parser.add_argument("--raw-sql", default=os.environ.get("RAW_SQL", ""),
                        help="Path to decrypted raw SQL dump.")
    parser.add_argument("--out-sql", default=os.environ.get("SQL_FILE", ""),
                        help="Destination path for prepared SQL restore file.")
    parser.add_argument("--validate-sqlite", action="store_true", default=False,
                        help="Execute the prepared SQL in an in-memory SQLite database to verify syntax and count rows.")
    parser.add_argument("--summary-file", default=os.environ.get("GITHUB_STEP_SUMMARY", ""),
                        help="Path to append Markdown summary report (e.g. GITHUB_STEP_SUMMARY).")
    return parser.parse_args()

def clean_identifier(name: str) -> str:
    return name.strip('`"[] \t\r\n')

def escape_sql_identifier(name: str) -> str:
    # SQLite uses double quotes for identifier escaping; internal quotes are doubled
    return '"' + name.replace('"', '""') + '"'

def is_system_object(name: str) -> bool:
    lower = name.lower()
    return lower.startswith("sqlite_") or lower.startswith("_cf_")

def extract_from_schema_json(path: str):
    objects = []
    if not path or not os.path.exists(path):
        return objects

    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            data = json.load(f)

        rows = []
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict) and "results" in item and isinstance(item["results"], list):
                    rows.extend(item["results"])
                elif isinstance(item, dict) and "name" in item:
                    rows.append(item)
        elif isinstance(data, dict):
            if "results" in data and isinstance(data["results"], list):
                rows.extend(data["results"])

        for r in rows:
            obj_type = str(r.get("type", "")).strip().lower()
            name = clean_identifier(str(r.get("name", "")))
            if name and not is_system_object(name) and obj_type in ("table", "view", "index", "trigger"):
                objects.append((obj_type, name))
    except Exception as e:
        print(f"Warning: Could not read schema JSON '{path}': {e}", file=sys.stderr)

    return objects

def extract_from_sql_text(path: str):
    objects = []
    if not path or not os.path.exists(path):
        return objects

    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()

        patterns = [
            ("trigger", r"CREATE\s+TRIGGER\s+(?:IF\s+NOT\s+EXISTS\s+)?([`\"\[]?\w+[`\"\]]?)"),
            ("index",   r"CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?([`\"\[]?\w+[`\"\]]?)"),
            ("view",    r"CREATE\s+VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([`\"\[]?\w+[`\"\]]?)"),
            ("table",   r"CREATE\s+(?:VIRTUAL\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([`\"\[]?\w+[`\"\]]?)"),
        ]

        for obj_type, pat in patterns:
            for match in re.findall(pat, content, re.IGNORECASE):
                name = clean_identifier(match)
                if name and not is_system_object(name):
                    objects.append((obj_type, name))
    except Exception as e:
        print(f"Warning: Could not read raw SQL '{path}': {e}", file=sys.stderr)

    return objects

def validate_in_memory_sqlite(sql_path: str, summary_file: str = ""):
    import sqlite3
    print(f"\n[Validation] Testing SQL restore in in-memory SQLite engine...")
    conn = sqlite3.connect(":memory:")
    with open(sql_path, "r", encoding="utf-8", errors="ignore") as f:
        full_sql = f.read()

    try:
        conn.executescript(full_sql)
    except Exception as e:
        print(f"::error::SQLite in-memory restore validation failed: {e}", file=sys.stderr)
        raise

    cur = conn.cursor()
    cur.execute("SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name")
    db_objects = cur.fetchall()

    table_counts = {}
    for obj_type, name in db_objects:
        if obj_type == "table":
            try:
                cur.execute(f'SELECT COUNT(*) FROM "{name}"')
                cnt = cur.fetchone()[0]
                table_counts[name] = cnt
            except Exception:
                table_counts[name] = "N/A"

    print(f"Validation succeeded! Total objects verified: {len(db_objects)}")
    for tbl, count in table_counts.items():
        print(f"  - Table '{tbl}': {count} rows")

    if summary_file:
        try:
            with open(summary_file, "a", encoding="utf-8") as sf:
                sf.write("\n### 🛡️ SQLite Backup Validation Report\n")
                sf.write(f"- **Status**: ✅ 100% Valid SQLite 3 Dump\n")
                sf.write(f"- **Verified Objects**: {len(db_objects)} total objects\n")
                sf.write("\n| Table Name | Verified Rows |\n| --- | --- |\n")
                for tbl, count in table_counts.items():
                    sf.write(f"| `{tbl}` | {count} |\n")
                sf.write("\n")
        except Exception as se:
            print(f"Warning: Could not write summary to '{summary_file}': {se}", file=sys.stderr)

    return True

def main():
    args = parse_args()

    if not args.raw_sql or not os.path.exists(args.raw_sql):
        print(f"Error: Raw SQL file '{args.raw_sql}' not found.", file=sys.stderr)
        sys.exit(1)

    if not args.out_sql:
        print("Error: Destination SQL path not specified.", file=sys.stderr)
        sys.exit(1)

    from_schema = extract_from_schema_json(args.schema_json)
    from_sql = extract_from_sql_text(args.raw_sql)

    # Combine objects uniquely (case-insensitively)
    seen = set()
    combined = []

    for obj_type, name in from_schema + from_sql:
        key = (obj_type, name.lower())
        if key not in seen:
            seen.add(key)
            combined.append((obj_type, name))

    # Safe SQLite drop ordering: triggers -> views -> indexes -> tables
    order_map = {"trigger": 0, "view": 1, "index": 2, "table": 3}
    combined.sort(key=lambda x: order_map.get(x[0], 4))

    drop_statements = [
        "-- Automatically generated by prepare-d1-restore.py",
        "PRAGMA foreign_keys = OFF;",
    ]

    for obj_type, name in combined:
        esc = escape_sql_identifier(name)
        if obj_type == "trigger":
            drop_statements.append(f"DROP TRIGGER IF EXISTS {esc};")
        elif obj_type == "view":
            drop_statements.append(f"DROP VIEW IF EXISTS {esc};")
        elif obj_type == "index":
            drop_statements.append(f"DROP INDEX IF EXISTS {esc};")
        elif obj_type == "table":
            drop_statements.append(f"DROP TABLE IF EXISTS {esc};")

    drop_statements.append("")

    with open(args.raw_sql, "r", encoding="utf-8", errors="ignore") as f:
        raw_content = f.read()

    os.makedirs(os.path.dirname(os.path.abspath(args.out_sql)), exist_ok=True)
    with open(args.out_sql, "w", encoding="utf-8") as f:
        f.write("\n".join(drop_statements) + "\n" + raw_content + "\nPRAGMA foreign_keys = ON;\n")

    print(f"Generated restore SQL with safe DROP statements for {len(combined)} objects:")
    for obj_type, name in combined:
        print(f"  - [{obj_type}] {name}")

    if args.validate_sqlite:
        validate_in_memory_sqlite(args.out_sql, args.summary_file)

if __name__ == "__main__":
    main()
