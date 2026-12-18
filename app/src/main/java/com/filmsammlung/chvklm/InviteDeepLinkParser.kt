package com.filmsammlung.chvklm

import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.Locale

sealed class InviteParseResult {
  data object None : InviteParseResult()
  data class Valid(val code: String) : InviteParseResult()
  data class Invalid(val rawUri: String, val rawCode: String, val reason: String) : InviteParseResult()
}

object InviteDeepLinkParser {
  private val HEX_32_REGEX = Regex("^[a-fA-F0-9]{32}$")
  private val ALNUM_8_REGEX = Regex("^[A-Za-z0-9]{8}$")
  private val ALNUM_ONLY_REGEX = Regex("^[A-Za-z0-9]+$")

  fun parse(rawUri: String?): InviteParseResult {
    val trimmed = rawUri?.trim().orEmpty()
    if (trimmed.isEmpty()) return InviteParseResult.None

    val hashIdx = trimmed.indexOf('#')
    val beforeHash = if (hashIdx >= 0) trimmed.substring(0, hashIdx) else trimmed
    val fragment = if (hashIdx >= 0) trimmed.substring(hashIdx + 1) else ""

    val queryIdx = beforeHash.indexOf('?')
    val beforeQuery = if (queryIdx >= 0) beforeHash.substring(0, queryIdx) else beforeHash
    val query = if (queryIdx >= 0) beforeHash.substring(queryIdx + 1) else ""

    val schemeSep = beforeQuery.indexOf("://")
    val scheme = if (schemeSep > 0) beforeQuery.substring(0, schemeSep).lowercase(Locale.ROOT) else ""
    val afterScheme = if (schemeSep >= 0) beforeQuery.substring(schemeSep + 3) else beforeQuery

    val host: String
    val path: String
    if (schemeSep >= 0) {
      val slashIdx = afterScheme.indexOf('/')
      if (slashIdx >= 0) {
        host = afterScheme.substring(0, slashIdx).lowercase(Locale.ROOT)
        path = afterScheme.substring(slashIdx)
      } else {
        host = afterScheme.lowercase(Locale.ROOT)
        path = ""
      }
    } else {
      host = ""
      path = afterScheme
    }

    val isCustomInviteScheme =
      (scheme == "app" && host == "invite") ||
        (scheme == "filmsammlung" && (host == "join" || host == "invite"))

    val queryParams = parseQueryParams(query)
    val fragQueryIdx = fragment.indexOf('?')
    val fragPath = if (fragQueryIdx >= 0) fragment.substring(0, fragQueryIdx) else fragment
    val fragParams = if (fragQueryIdx >= 0) parseQueryParams(fragment.substring(fragQueryIdx + 1)) else emptyMap()

    val hasPrimaryParam = queryParams.containsKey("code") || queryParams.containsKey("invite") ||
      fragParams.containsKey("code") || fragParams.containsKey("invite")
    val hasGroupParam = queryParams.containsKey("group") || fragParams.containsKey("group")

    val primaryQueryCandidate = queryParams["code"]
      ?: queryParams["invite"]
      ?: fragParams["code"]
      ?: fragParams["invite"]

    var detected = isCustomInviteScheme || hasPrimaryParam || hasGroupParam
    var rawCodeCandidate = primaryQueryCandidate

    if (rawCodeCandidate == null) {
      val pathMatch = extractFromInvitePath(path) ?: extractFromInvitePath(fragPath)
      if (!pathMatch.isNullOrBlank()) {
        detected = true
        rawCodeCandidate = pathMatch
      } else if (hasGroupParam) {
        detected = true
        rawCodeCandidate = queryParams["group"] ?: fragParams["group"]
      } else if (pathMatch != null) {
        detected = true
        rawCodeCandidate = pathMatch
      } else if (isCustomInviteScheme) {
        val seg = path.trim('/').substringBefore('/')
        if (seg.isNotEmpty()) {
          rawCodeCandidate = decodeComponent(seg)
        }
      }
    }

    if (!detected) return InviteParseResult.None

    val candidate = rawCodeCandidate?.trim().orEmpty()
    if (candidate.isEmpty()) {
      return InviteParseResult.Invalid(trimmed, "", "missing")
    }

    val sanitized = candidate.replace(Regex("[\\s-]+"), "")
    if (sanitized.isEmpty()) {
      return InviteParseResult.Invalid(trimmed, candidate, "missing")
    }
    if (!ALNUM_ONLY_REGEX.matches(sanitized)) {
      return InviteParseResult.Invalid(trimmed, candidate, "malformed")
    }

    return when {
      HEX_32_REGEX.matches(sanitized) -> InviteParseResult.Valid(sanitized.lowercase(Locale.ROOT))
      ALNUM_8_REGEX.matches(sanitized) -> InviteParseResult.Valid(sanitized.uppercase(Locale.ROOT))
      else -> InviteParseResult.Invalid(trimmed, candidate, "malformed")
    }
  }

  private fun extractFromInvitePath(rawPath: String): String? {
    if (rawPath.isBlank()) return null
    val segments = rawPath.split('/')
    for (i in segments.indices) {
      if (segments[i].equals("invite", ignoreCase = true)) {
        val next = segments.getOrNull(i + 1)?.trim().orEmpty()
        val decoded = decodeComponent(next)
        return if (decoded.equals("index.html", ignoreCase = true) || decoded.equals("index.htm", ignoreCase = true)) "" else decoded
      }
    }
    return null
  }

  private fun parseQueryParams(query: String): Map<String, String> {
    if (query.isBlank()) return emptyMap()
    val map = linkedMapOf<String, String>()
    for (part in query.split('&')) {
      if (part.isEmpty()) continue
      val eq = part.indexOf('=')
      val key = decodeComponent(if (eq >= 0) part.substring(0, eq) else part).lowercase(Locale.ROOT)
      val value = if (eq >= 0) decodeComponent(part.substring(eq + 1)) else ""
      if (key.isNotEmpty() && !map.containsKey(key)) {
        map[key] = value
      }
    }
    return map
  }

  private fun decodeComponent(raw: String): String {
    if (raw.isEmpty()) return ""
    return try {
      URLDecoder.decode(raw, StandardCharsets.UTF_8.name())
    } catch (_: Exception) {
      raw
    }
  }
}
