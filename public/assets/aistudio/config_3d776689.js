// Filmsammlung - Konfiguration & API-Management

const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w92';

// Nur Cloudflare Workers: Schlüssel liegen serverseitig im Worker, nicht im Browser
const TMDB_WORKER_URL = 'https://tmdb.luca-mathias.workers.dev/?path=';
const DTDD_WORKER_URL = 'https://ddd-proxy.luca-mathias.workers.dev/?url=';
function tmdbUrl(pathAndQuery) { return TMDB_WORKER_URL + encodeURIComponent(pathAndQuery); }

// Storage Keys
const STORAGE_KEY_MOVIES = 'filmsammlung_movies_v1';
const STORAGE_KEY_SETTINGS = 'filmsammlung_settings_v1';
const STORAGE_KEY_COLLECTIONS = 'filmsammlung_collections_v1'; // Cache für TMDB-Filmreihen


// DoesTheDogDie wird direkt aus dem Browser abgefragt. Optional kann in den Einstellungen
// ein CORS-Proxy-Präfix hinterlegt werden (z. B. "https://corsproxy.io/?"); die Ziel-URL wird angehängt.
const DTDD_BASE_URL = 'https://www.doesthedogdie.com';
const STORAGE_KEY_TERMINAL = 'filmsammlung_terminal_enabled';


// Alle verfügbaren Export-Spalten (Reihenfolge = Reihenfolge in der Datei)
const EXPORT_COLUMNS = [
    { key: 'title', label: 'Titel', width: 40 },
    { key: 'originalTitle', label: 'Originaltitel', width: 30 },
    { key: 'year', label: 'Jahr', width: 8 },
    { key: 'fsk', label: 'FSK', width: 15 },
    { key: 'genres', label: 'Genres', width: 35 },
    { key: 'director', label: 'Regie', width: 25 },
    { key: 'runtime', label: 'Laufzeit (Min.)', width: 14 },
    { key: 'rating', label: 'Bewertung', width: 12 },
    { key: 'shelf', label: 'Sortierung (Regal-Fach)', width: 20 },
    { key: 'series', label: 'Filmreihe / Serie (inkl. fehlende Teile)', width: 50 },
    { key: 'note', label: 'Notiz', width: 30 },
    { key: 'triggers', label: 'Triggerwarnungen (DoesTheDogDie – Deutsch)', width: 60 },
    { key: 'triggersChecked', label: 'Trigger-Prüfstatus', width: 16 },
    { key: 'dtddLink', label: 'DoesTheDogDie-Link', width: 45 },
    { key: 'source', label: 'Datenquelle', width: 15 }
];
const DEFAULT_EXPORT_COLUMNS = ['title', 'originalTitle', 'year', 'fsk', 'genres', 'director', 'runtime', 'shelf', 'series', 'triggers', 'triggersChecked'];

// Englisch → Deutsch: DoesTheDogDie-Themen (Schlüssel normalisiert: klein, ohne Satzzeichen)
const DTDD_TOPIC_TRANSLATIONS_DE = {
    // Tiere
    'a dog dies': 'Ein Hund stirbt',
    'the dog dies': 'Ein Hund stirbt',
    'does the dog die': 'Ein Hund stirbt',
    'a cat dies': 'Eine Katze stirbt',
    'does the cat die': 'Eine Katze stirbt',
    'an animal dies': 'Ein Tier stirbt',
    'a pet dies': 'Ein Haustier stirbt',
    'a horse dies': 'Ein Pferd stirbt',
    'an animal is sad': 'Ein Tier leidet / ist traurig',
    'a dog is hurt': 'Ein Hund wird verletzt',
    'a dog gets hurt': 'Ein Hund wird verletzt',
    'a cat is hurt': 'Eine Katze wird verletzt',
    'an animal is abused': 'Tierquälerei',
    'animal cruelty': 'Tierquälerei',
    'animals are abused': 'Tierquälerei',
    'a dog fights': 'Hundekampf',
    'a dog is abused': 'Ein Hund wird misshandelt',
    'a horse is hurt': 'Ein Pferd wird verletzt',
    'a pet is abandoned': 'Ein Haustier wird ausgesetzt',
    'there are spiders': 'Spinnen',
    'spiders': 'Spinnen',
    'there are snakes': 'Schlangen',
    'snakes': 'Schlangen',
    'there are bugs': 'Insekten / Krabbeltiere',
    'there are rats': 'Ratten',
    'there are sharks': 'Haie',
    'sharks': 'Haie',
    // Tod & Sterben
    'someone dies': 'Eine Person stirbt',
    'a parent dies': 'Ein Elternteil stirbt',
    'a mother dies': 'Eine Mutter stirbt',
    'a father dies': 'Ein Vater stirbt',
    'a child dies': 'Ein Kind stirbt',
    'a kid dies': 'Ein Kind stirbt',
    'a baby dies': 'Ein Baby stirbt',
    'a pregnant person dies': 'Eine schwangere Person stirbt',
    'a lgbt person dies': 'Eine LGBTQ+-Person stirbt',
    'an lgbt person dies': 'Eine LGBTQ+-Person stirbt',
    'the black guy dies first': 'Schwarze Figur stirbt zuerst (Klischee)',
    'a main character dies': 'Eine Hauptfigur stirbt',
    'someone dies by suicide': 'Suizid',
    'someone commits suicide': 'Suizid',
    'suicide': 'Suizid',
    'someone attempts suicide': 'Suizidversuch',
    'suicide attempt': 'Suizidversuch',
    'someone talks about suicide': 'Suizidgedanken / Gespräch über Suizid',
    'suicidal thoughts': 'Suizidgedanken',
    'someone self harms': 'Selbstverletzung',
    'self harm': 'Selbstverletzung',
    'someone cuts themselves': 'Selbstverletzung (Ritzen)',
    'there is a funeral': 'Beerdigung',
    'a dead body is shown': 'Leiche wird gezeigt',
    'there are dead bodies': 'Leichen werden gezeigt',
    'someone is buried alive': 'Lebendig begraben',
    'someone is terminally ill': 'Unheilbare Krankheit',
    'terminal illness': 'Unheilbare Krankheit',
    'someone has cancer': 'Krebserkrankung',
    'cancer': 'Krebserkrankung',
    'someone has a miscarriage': 'Fehlgeburt',
    'miscarriage': 'Fehlgeburt',
    'abortion': 'Schwangerschaftsabbruch',
    'someone has an abortion': 'Schwangerschaftsabbruch',
    'someone drowns': 'Ertrinken',
    'drowning': 'Ertrinken',
    'someone suffocates': 'Ersticken',
    'someone is strangled': 'Strangulation / Würgen',
    'someone is hanged': 'Erhängen',
    'someone falls to their death': 'Tödlicher Sturz',
    'someone is burned alive': 'Bei lebendigem Leib verbrannt',
    'someone is decapitated': 'Enthauptung',
    'someone is eaten': 'Jemand wird gefressen',
    'cannibalism': 'Kannibalismus',
    // Gewalt
    'sexual assault': 'Sexuelle Gewalt',
    'someone is sexually assaulted': 'Sexuelle Gewalt',
    'rape': 'Vergewaltigung',
    'someone is raped': 'Vergewaltigung',
    'rape is mentioned': 'Vergewaltigung wird erwähnt',
    'sexual assault is mentioned': 'Sexuelle Gewalt wird erwähnt',
    'child abuse': 'Kindesmisshandlung',
    'a child is abused': 'Kindesmisshandlung',
    'a kid is abused': 'Kindesmisshandlung',
    'child sexual abuse': 'Sexueller Kindesmissbrauch',
    'a child is sexually abused': 'Sexueller Kindesmissbrauch',
    'pedophilia': 'Pädophilie',
    'incest': 'Inzest',
    'domestic violence': 'Häusliche Gewalt',
    'there is domestic violence': 'Häusliche Gewalt',
    'someone is abused': 'Misshandlung',
    'emotional abuse': 'Emotionaler Missbrauch',
    'there is emotional abuse': 'Emotionaler Missbrauch',
    'gaslighting': 'Gaslighting / psychische Manipulation',
    'someone is gaslit': 'Gaslighting / psychische Manipulation',
    'someone is kidnapped': 'Entführung',
    'kidnapping': 'Entführung',
    'a child is kidnapped': 'Kindesentführung',
    'someone is tortured': 'Folter',
    'torture': 'Folter',
    'there is gun violence': 'Waffengewalt',
    'gun violence': 'Waffengewalt',
    'someone is shot': 'Jemand wird angeschossen / erschossen',
    'a school shooting': 'Amoklauf an einer Schule',
    'school shooting': 'Amoklauf an einer Schule',
    'mass shooting': 'Amoklauf / Massenschießerei',
    'there is a mass shooting': 'Amoklauf / Massenschießerei',
    'someone is stabbed': 'Messerangriff',
    'there is a knife': 'Messer / Stichwaffen',
    'someone is beaten up': 'Körperliche Gewalt / Schlägerei',
    'there is a fight': 'Schlägerei',
    'police brutality': 'Polizeigewalt',
    'there is police brutality': 'Polizeigewalt',
    'there is a bombing': 'Bombenanschlag',
    'terrorism': 'Terrorismus',
    'there is a terrorist attack': 'Terroranschlag',
    'there is war': 'Krieg',
    'war': 'Krieg',
    'genocide': 'Völkermord',
    'there is genocide': 'Völkermord',
    'the holocaust': 'Holocaust',
    'there is a car crash': 'Autounfall',
    'car crash': 'Autounfall',
    'a plane crashes': 'Flugzeugabsturz',
    'there is a plane crash': 'Flugzeugabsturz',
    'a house fire': 'Wohnungsbrand / Feuer',
    'there is a fire': 'Brand / Feuer',
    'there is a natural disaster': 'Naturkatastrophe',
    'an earthquake': 'Erdbeben',
    'someone is executed': 'Hinrichtung',
    'execution': 'Hinrichtung',
    'someone is murdered': 'Mord',
    'murder': 'Mord',
    'someone is stalked': 'Stalking',
    'stalking': 'Stalking',
    'someone is held captive': 'Gefangenschaft',
    'there is human trafficking': 'Menschenhandel',
    'human trafficking': 'Menschenhandel',
    'slavery': 'Sklaverei',
    'there is slavery': 'Sklaverei',
    'someone is lynched': 'Lynchmord',
    'there is a home invasion': 'Einbruch / Hausüberfall',
    'home invasion': 'Einbruch / Hausüberfall',
    'someone is possessed': 'Besessenheit',
    'there is an exorcism': 'Exorzismus',
    'violence': 'Gewalt',
    // Körper & Medizin
    'blood gore': 'Blut / drastische Verletzungen',
    'blood': 'Blut',
    'gore': 'Drastische Gewaltdarstellung (Gore)',
    'there is blood': 'Blut',
    'there is gore': 'Drastische Gewaltdarstellung (Gore)',
    'there is body horror': 'Body-Horror',
    'body horror': 'Body-Horror',
    'needles syringes': 'Nadeln / Spritzen',
    'needles': 'Nadeln / Spritzen',
    'there are needles': 'Nadeln / Spritzen',
    'there are needles syringes': 'Nadeln / Spritzen',
    'someone vomits': 'Erbrechen',
    'vomiting': 'Erbrechen',
    'someone throws up': 'Erbrechen',
    'there is excessive gore': 'Exzessive Gewaltdarstellung',
    'someone loses a limb': 'Verlust von Gliedmaßen / Amputation',
    'amputation': 'Amputation',
    'someone loses their teeth': 'Zahnverletzungen',
    'teeth damage': 'Zahnverletzungen',
    'eye trauma': 'Augenverletzung',
    'there is eye trauma': 'Augenverletzung',
    'someone has a seizure': 'Krampfanfall',
    'seizures': 'Krampfanfall',
    'there is surgery': 'Operation / Chirurgie',
    'surgery': 'Operation / Chirurgie',
    'medical procedures': 'Medizinische Eingriffe',
    'someone is in a hospital': 'Krankenhausszenen',
    'hospital scenes': 'Krankenhausszenen',
    'someone gives birth': 'Geburt',
    'childbirth': 'Geburt',
    'someone is pregnant': 'Schwangerschaft',
    'pregnancy': 'Schwangerschaft',
    'there is a disease': 'Krankheit / Epidemie',
    'a pandemic': 'Pandemie / Seuche',
    'someone has dementia': 'Demenz',
    'dementia': 'Demenz',
    'someone has an eating disorder': 'Essstörung',
    'eating disorders': 'Essstörung',
    'eating disorder': 'Essstörung',
    'body shaming': 'Body-Shaming',
    'there is body shaming': 'Body-Shaming',
    'fat jokes': 'Witze über Körpergewicht',
    'there are fat jokes': 'Witze über Körpergewicht',
    'someone is fat shamed': 'Witze über Körpergewicht',
    'there is nudity': 'Nacktheit',
    'nudity': 'Nacktheit',
    'there are sex scenes': 'Sexszenen',
    'sex scenes': 'Sexszenen',
    'sexual content': 'Sexuelle Inhalte',
    // Psychische Gesundheit
    'mental illness': 'Psychische Erkrankung',
    'someone is mentally ill': 'Psychische Erkrankung',
    'there is a mental institution': 'Psychiatrische Einrichtung',
    'someone is institutionalized': 'Einweisung in die Psychiatrie',
    'someone has a panic attack': 'Panikattacke',
    'panic attacks': 'Panikattacke',
    'someone has ptsd': 'Posttraumatische Belastungsstörung (PTBS)',
    'ptsd': 'Posttraumatische Belastungsstörung (PTBS)',
    'someone is depressed': 'Depression',
    'depression': 'Depression',
    'someone hallucinates': 'Halluzinationen',
    'hallucinations': 'Halluzinationen',
    'someone has a mental breakdown': 'Psychischer Zusammenbruch',
    'someone is gaslighted': 'Gaslighting / psychische Manipulation',
    'there is a ableism': 'Ableismus / Behindertenfeindlichkeit',
    'ableism': 'Ableismus / Behindertenfeindlichkeit',
    'there is ableist language': 'Ableistische Sprache',
    'the r word is used': 'Abwertende Sprache gegenüber Menschen mit Behinderung',
    'there is grief': 'Trauer / Verlust',
    'someone is grieving': 'Trauer / Verlust',
    'someone is lonely': 'Einsamkeit',
    'there is isolation': 'Isolation / Einsamkeit',
    'there is a dissociation': 'Dissoziation',
    'someone dissociates': 'Dissoziation',
    'there is paranoia': 'Paranoia',
    'someone has amnesia': 'Gedächtnisverlust',
    // Sucht
    'drug abuse': 'Drogenmissbrauch',
    'drug use': 'Drogenkonsum',
    'there is drug use': 'Drogenkonsum',
    'someone uses drugs': 'Drogenkonsum',
    'someone overdoses': 'Überdosis',
    'overdose': 'Überdosis',
    'alcohol abuse': 'Alkoholmissbrauch',
    'alcoholism': 'Alkoholabhängigkeit',
    'someone is an alcoholic': 'Alkoholabhängigkeit',
    'there is alcohol abuse': 'Alkoholmissbrauch',
    'someone drinks alcohol': 'Alkoholkonsum',
    'someone smokes': 'Rauchen',
    'smoking': 'Rauchen',
    'there is addiction': 'Sucht / Abhängigkeit',
    'addiction': 'Sucht / Abhängigkeit',
    'gambling': 'Glücksspiel',
    'someone relapses': 'Rückfall (Sucht)',
    'someone is drugged': 'Jemandem werden Drogen verabreicht',
    // Soziales & Diskriminierung
    'bullying': 'Mobbing',
    'someone is bullied': 'Mobbing',
    'there is bullying': 'Mobbing',
    'cyberbullying': 'Cybermobbing',
    'homophobia': 'Homophobie',
    'there is homophobia': 'Homophobie',
    'transphobia': 'Transphobie',
    'there is transphobia': 'Transphobie',
    'homophobia transphobia': 'Homophobie / Transphobie',
    'someone is outed': 'Zwangsouting',
    'someone is misgendered': 'Misgendern',
    'someone is deadnamed': 'Deadnaming',
    'conversion therapy': 'Konversionstherapie',
    'racism': 'Rassismus',
    'there is racism': 'Rassismus',
    'there are racial slurs': 'Rassistische Beleidigungen',
    'antisemitism': 'Antisemitismus',
    'there is antisemitism': 'Antisemitismus',
    'sexism': 'Sexismus',
    'there is sexism': 'Sexismus',
    'misogyny': 'Frauenfeindlichkeit',
    'there is misogyny': 'Frauenfeindlichkeit',
    'there is hate speech': 'Hassrede',
    'religious trauma': 'Religiöses Trauma',
    'there is religious trauma': 'Religiöses Trauma',
    'someone is cheated on': 'Untreue / Fremdgehen',
    'cheating': 'Untreue / Fremdgehen',
    'infidelity': 'Untreue / Fremdgehen',
    'there is a divorce': 'Scheidung / Trennung der Eltern',
    'divorce': 'Scheidung / Trennung der Eltern',
    'a parent abandons a child': 'Verlassenwerden durch Elternteil',
    'someone is abandoned': 'Verlassenwerden',
    'someone is homeless': 'Obdachlosigkeit',
    'there is poverty': 'Armut',
    'someone is humiliated': 'Demütigung',
    'there is public humiliation': 'Öffentliche Demütigung',
    'someone is manipulated': 'Manipulation',
    'there is a toxic relationship': 'Toxische Beziehung',
    'there is an abusive relationship': 'Gewalttätige Beziehung',
    'someone is betrayed': 'Verrat',
    'there is infertility': 'Unfruchtbarkeit',
    'there is foster care': 'Pflegefamilie / Heimunterbringung',
    'someone is adopted': 'Adoption',
    'there is a parental death': 'Tod eines Elternteils',
    // Sinne & Ängste
    'flashing lights': 'Flackernde Lichter (Epilepsiegefahr)',
    'there are flashing lights': 'Flackernde Lichter (Epilepsiegefahr)',
    'flashing lights or images': 'Flackernde Lichter / Bilder (Epilepsiegefahr)',
    'jumpscares': 'Jumpscares (Schreckmomente)',
    'there are jump scares': 'Jumpscares (Schreckmomente)',
    'there are jumpscares': 'Jumpscares (Schreckmomente)',
    'jump scares': 'Jumpscares (Schreckmomente)',
    'claustrophobia': 'Enge Räume (Klaustrophobie)',
    'claustrophobic scenes': 'Enge Räume (Klaustrophobie)',
    'there are claustrophobic scenes': 'Enge Räume (Klaustrophobie)',
    'someone is trapped': 'Eingesperrt sein',
    'heights': 'Höhen (Höhenangst)',
    'there are heights': 'Höhen (Höhenangst)',
    'a fear of heights': 'Höhen (Höhenangst)',
    'there is shaky cam': 'Wackelkamera (Übelkeit)',
    'shaky cam': 'Wackelkamera (Übelkeit)',
    'there is screaming': 'Schreien',
    'screaming': 'Schreien',
    'loud noises': 'Laute Geräusche',
    'there are loud noises': 'Laute Geräusche',
    'there are clowns': 'Clowns',
    'clowns': 'Clowns',
    'there are ghosts': 'Geister',
    'there are zombies': 'Zombies',
    'there are dolls': 'Unheimliche Puppen',
    'creepy dolls': 'Unheimliche Puppen',
    'there are demons': 'Dämonen',
    'there is a hostage situation': 'Geiselnahme',
    'deep water': 'Tiefes Wasser',
    'there is deep water': 'Tiefes Wasser',
    'there are thunderstorms': 'Gewitter',
    'darkness': 'Dunkelheit',
    'someone is chased': 'Verfolgungsjagd / Verfolgung',
    'there is vehicular violence': 'Gewalt mit Fahrzeugen',
    'there is a sad ending': 'Trauriges Ende',
    'sad ending': 'Trauriges Ende',
    'there is an unhappy ending': 'Trauriges Ende',
    'someone cries': 'Weinen / emotionale Szenen',
    'there is a cliffhanger': 'Offenes Ende / Cliffhanger',
    'there is profanity': 'Vulgäre Sprache',
    'swearing': 'Vulgäre Sprache',
    'there is excessive swearing': 'Vulgäre Sprache',
    'someone is ghosted': 'Kontaktabbruch (Ghosting)',
    'existential dread': 'Existenzielle Angst',
    'there is existential dread': 'Existenzielle Angst',
    'apocalypse': 'Apokalypse / Weltuntergang',
    'the world ends': 'Apokalypse / Weltuntergang',
    'there is a time loop': 'Zeitschleife',
    'there is a pandemic': 'Pandemie / Seuche',
    // Ergänzt (Lauf 7)
    'a sex scene': 'Sexszene',
    'sex scene': 'Sexszene',
    'child death': 'Tod eines Kindes',
    'death of a child': 'Tod eines Kindes',
    'death of a parent': 'Tod eines Elternteils',
    'stillbirth': 'Totgeburt',
    'racial slurs': 'Rassistische Beleidigungen',
    'xenophobia': 'Fremdenfeindlichkeit',
    'hate speech': 'Hassrede',
    'prison': 'Gefängnis',
    'homelessness': 'Obdachlosigkeit',
    'poverty': 'Armut',
    'panic attack': 'Panikattacke',
    'insects': 'Insekten',
    'plane crash': 'Flugzeugabsturz',
    'fire': 'Feuer',
    'a fire': 'Feuer',
    'strong language': 'Starke Sprache',
    'mutilation': 'Verstümmelung',
    'decapitation': 'Enthauptung',
    'dismemberment': 'Zerstückelung',
    'hanging': 'Erhängen',
    'hospital': 'Krankenhaus',
    'chronic pain': 'Chronische Schmerzen',
    'exorcism': 'Exorzismus',
    'possession': 'Besessenheit',
    'a cult': 'Sekte',
    'cults': 'Sekte',
    'religious persecution': 'Religiöse Verfolgung',
    'someone is hit': 'Körperliche Gewalt',
    'physical abuse': 'Körperliche Misshandlung',
    'zombies': 'Zombies',
    'ghosts': 'Geister',
    'a haunting': 'Spuk',
};

// DoesTheDogDie-Thema → Deutsch (gibt { de, translated } zurück)
function normalizeDtddTopicKey(text) {
    return String(text || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9äöüß]+/g, ' ').trim();
}

function translateDtddTopic(...candidates) {
    for (const c of candidates) {
        const key = normalizeDtddTopicKey(c);
        if (key && DTDD_TOPIC_TRANSLATIONS_DE[key]) {
            return { de: DTDD_TOPIC_TRANSLATIONS_DE[key], translated: true };
        }
        // Variante ohne einleitendes "does/is/are ... ?" bzw. "there is/are"
        const stripped = key.replace(/^(does|do|is|are|was|were|will)\s+/, '').replace(/^(there is|there are)\s+/, '');
        if (stripped && DTDD_TOPIC_TRANSLATIONS_DE[stripped]) {
            return { de: DTDD_TOPIC_TRANSLATIONS_DE[stripped], translated: true };
        }
    }
    // Unbekanntes Thema: Wortlaut bereinigen, aber nichts verstecken
    const raw = String(candidates.find(c => c) || '').replace(/\?+$/, '').replace(/\s+/g, ' ').trim();
    const cleaned = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Unbekannter Trigger';
    return { de: cleaned, translated: false };
}

// Anzeige-Label eines Triggers: immer Deutsch – auch für bereits gespeicherte, gemischte Einträge
function getTriggerDisplay(t) {
    const hit = translateDtddTopic(t.enName, t.enShort, t.enQuestion);
    if (hit.translated) return { de: hit.de, translated: true };
    return { de: t.deName || hit.de, translated: t.translated !== false };
}

// Default custom sorting categories for physical disc organization (shelf bins)
const DEFAULT_SHELF_CATEGORIES = [
    'Fantasy',
    'Thriller',
    'Hero',
    'Drama',
    'Sci-Fi',
    'Action',
    'Adventure',
    'Comedy',
    'Utopia/Distopia',
    'Romance',
    'Anime',
    'Krimi',
    'Biographie',
    'Western',
    'Kinder',
    'RomCom'
];

// Standard-Einstellungen
const DEFAULT_SETTINGS = {
    // DoesTheDogDie: Cloudflare-Worker-Proxy (fest eingebaut), Rate-Limits
    dtddRequestsPerMinute: 10,
    dtddRequestsPerMonth: 1000,
    theme: 'auto',
    defaultSort: 'title-asc',
    defaultGroupBy: '',
    unknownFskPosition: 'end',
    sortLocale: 'de',
    autoSortOnAdd: true,
    duplicateAction: 'skip',
    importColumnIndex: 0,
    skipHeaderRow: false,
    autoRefetchMissing: false,
    exportScope: 'all',
    exportSortBy: 'title-asc',
    requestDelayMs: 300,
    metadataSource: 'auto',
    shelfCategories: DEFAULT_SHELF_CATEGORIES,
    exportColumns: DEFAULT_EXPORT_COLUMNS,
    exportFormat: 'xlsx'
};

let settings = { ...DEFAULT_SETTINGS };

// Einstellungen laden
function loadSettings() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY_SETTINGS);
        if (stored) {
            const parsed = JSON.parse(stored);
            settings = { ...DEFAULT_SETTINGS, ...parsed };
        }
    } catch (e) {
        console.warn('Konnte Einstellungen nicht laden:', e);
    }
}

// Einstellungen speichern
function saveSettings() {
    try {
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch (e) {
        console.warn('Konnte Einstellungen nicht speichern:', e);
    }
}

// Einzelne Einstellung speichern und anwenden
function saveSetting(key, value) {
    settings[key] = value;
    saveSettings();
    
    // Sofortige Anwendung für bestimmte Einstellungen
    switch (key) {
        case 'theme':
            applyTheme(value);
            break;
        case 'defaultSort':
            currentSort = parseSortValue(value);
            applyFilters();
            break;
        case 'sortLocale':
            applyFilters();
            break;
    }
    
    showToast(`Einstellung gespeichert: ${key}`);
}

// Einstellungen in UI laden
function loadSettingsToUI() {
    try {
        // Theme
        const themeSelect = document.getElementById('theme-select');
        if (themeSelect) themeSelect.value = settings.theme;
        
        // Default Sort
        const sortSelect = document.getElementById('default-sort-select');
        if (sortSelect) sortSelect.value = settings.defaultSort;
        
        // Default Group By
        const groupSelect = document.getElementById('default-group-select');
        if (groupSelect) groupSelect.value = settings.defaultGroupBy;
        
        // Unknown FSK Position
        const fskPosSelect = document.getElementById('unknown-fsk-select');
        if (fskPosSelect) fskPosSelect.value = settings.unknownFskPosition;
        
        // Sort Locale
        const localeSelect = document.getElementById('sort-locale-select');
        if (localeSelect) localeSelect.value = settings.sortLocale;
        
        // Auto Sort on Add
        const autoSortCheck = document.getElementById('auto-sort-check');
        if (autoSortCheck) autoSortCheck.checked = settings.autoSortOnAdd;
        
        // Skip Header Row
        const skipHeaderCheck = document.getElementById('skip-header-check');
        if (skipHeaderCheck) skipHeaderCheck.checked = settings.skipHeaderRow;
        
        // Import Column Index
        const importColSelect = document.getElementById('import-column-select');
        if (importColSelect) importColSelect.value = settings.importColumnIndex;
        
        // Export Scope
        const exportScopeSelect = document.getElementById('export-scope-select');
        if (exportScopeSelect) exportScopeSelect.value = settings.exportScope;
        
        // Metadata Source
        const metaSourceSelect = document.getElementById('metadata-source-select');
        if (metaSourceSelect) metaSourceSelect.value = settings.metadataSource;
        
        // Request Delay
        const delaySelect = document.getElementById('request-delay-select');
        if (delaySelect) delaySelect.value = settings.requestDelayMs;
        
        // Auto Refetch Missing
        const autoRefetchCheck = document.getElementById('auto-refetch-check');
        if (autoRefetchCheck) autoRefetchCheck.checked = settings.autoRefetchMissing;
        
        // Export Sort By
        const exportSortSelect = document.getElementById('export-sort-select');
        if (exportSortSelect) exportSortSelect.value = settings.exportSortBy;
        
        // Duplicate Action
        const duplicateActionSelect = document.getElementById('duplicate-action-select');
        if (duplicateActionSelect) duplicateActionSelect.value = settings.duplicateAction;
    } catch (e) {
        console.warn('Konnte Einstellungen nicht in UI laden:', e);
    }
}

// Sort-Wert parsen
function parseSortValue(sortStr) {
    const parts = sortStr.split('-');
    return { key: parts[0], dir: parts[1] === 'desc' ? -1 : 1 };
}

// Proxy- und Limit-Einstellungen laden
function loadDtddKey() {
    try {
        // Alte, im Browser gespeicherte Schlüssel entfernen (Schlüssel liegen nur noch im Worker)
        localStorage.removeItem('filmsammlung_tmdb_key');
        localStorage.removeItem('filmsammlung_dtdd_key');
        const minInput = document.getElementById('dtdd-limit-minute');
        if (minInput) minInput.value = settings.dtddRequestsPerMinute;
        const monthInput = document.getElementById('dtdd-limit-month');
        if (monthInput) monthInput.value = settings.dtddRequestsPerMonth;
    } catch (e) {}
    applyTerminalVisibility();
    updateDtddUsageStatus();
}

function saveDtddLimits() {
    const perMin = document.getElementById('dtdd-limit-minute');
    const perMonth = document.getElementById('dtdd-limit-month');
    if (perMin) saveSetting('dtddRequestsPerMinute', Math.max(1, Math.min(60, parseInt(perMin.value, 10) || 10)));
    if (perMonth) saveSetting('dtddRequestsPerMonth', Math.max(1, parseInt(perMonth.value, 10) || 1000));
    updateDtddUsageStatus();
}

// ===== Request/Response-Terminal =====
let terminalAction = null;   // Name der gerade laufenden Aktion (nur während einer Aktion protokolliert)
const terminalLines = [];

function isTerminalEnabled() {
    try { return localStorage.getItem(STORAGE_KEY_TERMINAL) === '1'; } catch (e) { return false; }
}

function setTerminalEnabled(on) {
    try { localStorage.setItem(STORAGE_KEY_TERMINAL, on ? '1' : '0'); } catch (e) {}
    applyTerminalVisibility();
}

function applyTerminalVisibility() {
    const panel = document.getElementById('terminal-panel');
    if (panel) panel.style.display = isTerminalEnabled() ? '' : 'none';
    const check = document.getElementById('terminal-enabled-check');
    if (check) check.checked = isTerminalEnabled();
}

// Schlüssel nie im Log anzeigen
function redactUrl(url) {
    return String(url).replace(/([?&](api_key|X-API-KEY)=)[^&]*/gi, '$1***');
}

function terminalLog(text) {
    terminalLines.push(text);
    if (terminalLines.length > 1000) terminalLines.shift();
    const el = document.getElementById('terminal-log');
    if (el) {
        el.textContent = terminalLines.join('\n');
        el.scrollTop = el.scrollHeight;
    }
}

function clearTerminal() {
    terminalLines.length = 0;
    const el = document.getElementById('terminal-log');
    if (el) el.textContent = '';
}

async function copyTerminal() {
    try {
        await navigator.clipboard.writeText(terminalLines.join('\n'));
        showToast('Terminal-Log kopiert');
    } catch (e) {
        showToast('Kopieren fehlgeschlagen');
    }
}

// Startet eine protokollierte Aktion (z. B. "Trigger für alle Filme neu laden")
async function runTerminalAction(name, fn) {
    terminalAction = name;
    const logging = isTerminalEnabled();
    if (logging) terminalLog(`━━ ${name} gestartet (${new Date().toLocaleString('de-DE')})`);
    try {
        return await fn();
    } finally {
        if (logging) terminalLog(`━━ ${name} beendet`);
        terminalAction = null;
    }
}

// fetch: protokolliert (während einer Aktion, bei aktivem Terminal) und merkt sich Rate-Limit-Header von TMDB/DoesTheDogDie
const nativeFetch = window.fetch.bind(window);
window.fetch = async function (input, init) {
    const rawUrl = typeof input === 'string' ? input : (input.url || String(input));
    const isTmdb = rawUrl.includes('tmdb.luca-mathias.workers.dev');
    const isDtdd = rawUrl.includes('ddd-proxy.luca-mathias.workers.dev');
    const logging = !!terminalAction && isTerminalEnabled();
    if (!logging && !isTmdb && !isDtdd) return nativeFetch(input, init);
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    const url = redactUrl(rawUrl);
    const started = performance.now();
    const prefix = `[${new Date().toLocaleTimeString('de-DE')}] ${terminalAction || '–'} | ${method} ${url}`;
    try {
        const res = await nativeFetch(input, init);
        if (isTmdb || isDtdd) recordRateHeaders(isDtdd ? 'DoesTheDogDie' : 'TMDB', res);
        if (logging) {
            let summary = '';
            try { summary = (await res.clone().text()).replace(/\s+/g, ' ').slice(0, 300); } catch (e) {}
            const ms = Math.round(performance.now() - started);
            terminalLog(`${prefix}\n    → HTTP ${res.status} (${ms} ms) ${summary}`);
        }
        return res;
    } catch (e) {
        if (logging) terminalLog(`${prefix}\n    → FEHLER: ${e.message}`);
        throw e;
    }
};

// Shelf categories verwalten
function getShelfCategories() {
    return settings.shelfCategories || DEFAULT_SHELF_CATEGORIES;
}

function setShelfCategories(categories) {
    settings.shelfCategories = categories;
    saveSettings();
}

// Filme aus localStorage laden
function loadMovies() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY_MOVIES);
        if (stored) {
            const movies = JSON.parse(stored);
            // Status zurücksetzen für neu geladene Filme
            movies.forEach(m => {
                if (m.status === 'loading') m.status = 'pending';
            });
            return movies;
        }
    } catch (e) {
        console.warn('Konnte Filme nicht laden:', e);
    }
    return [];
}

// Filme in localStorage speichern
function saveMovies(movies) {
    try {
        localStorage.setItem(STORAGE_KEY_MOVIES, JSON.stringify(movies));
    } catch (e) {
        console.warn('Konnte Filme nicht speichern:', e);
    }
}

// Toast-Benachrichtigung anzeigen
let toastTimeout;
function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.classList.add('show');
    
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Theme anwenden
function applyTheme(theme) {
    const root = document.documentElement;
    
    if (theme === 'light') {
        root.style.colorScheme = 'light';
        root.classList.remove('dark-mode');
    } else if (theme === 'dark') {
        root.style.colorScheme = 'dark';
        root.classList.add('dark-mode');
    } else {
        // Auto - remove manual overrides
        root.style.colorScheme = '';
        root.classList.remove('dark-mode');
    }
}

// Einstellungen beim Laden der Seite wiederherstellen
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    loadDtddKey();
    
    // Theme anwenden
    applyTheme(settings.theme);
    
    // Default Sort setzen
    currentSort = parseSortValue(settings.defaultSort);
});

// Einstellungen-Panel umschalten
function toggleSettings() {
    const content = document.getElementById('settings-content');
    const icon = document.getElementById('settings-toggle-icon');
    
    if (content.style.display === 'none') {
        content.style.display = 'block';
        icon.textContent = '▲';
        loadSettingsToUI();
    } else {
        content.style.display = 'none';
        icon.textContent = '▼';
    }
}

// ===== Offline-Bildcache (Service Worker, Cache Storage "filmsammlung-images-v1") =====
if ('serviceWorker' in navigator && 'caches' in window && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(err => console.warn('Offline-Cache nicht verfügbar:', err));
    });
}
// Nicht gecachte Bilder offline ausblenden statt kaputtem Symbol
document.addEventListener('error', e => {
    if (e.target instanceof HTMLImageElement) e.target.style.visibility = 'hidden';
}, true);
