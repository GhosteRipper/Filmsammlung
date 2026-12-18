package com.filmsammlung.chvklm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class InviteDeepLinkParserTest {
  @Test
  fun returnsNoneForEmptyOrRegularUrls() {
    assertEquals(InviteParseResult.None, InviteDeepLinkParser.parse(null))
    assertEquals(InviteParseResult.None, InviteDeepLinkParser.parse(""))
    assertEquals(InviteParseResult.None, InviteDeepLinkParser.parse("https://filmsammlung.local/filmsammlung.html"))
  }

  @Test
  fun parsesQueryParamFormatsAndSanitizes() {
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("https://example.com/filmsammlung.html?code=AB12CD34")
    )
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("https://example.com/filmsammlung.html?invite=%20ab12-cd34%20")
    )
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("https://example.com/#/?code=ab12cd34")
    )
  }

  @Test
  fun parsesPathInviteFormats() {
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite/xy98zw76")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite?code=xy98-zw76")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite/index.html?code=xy98-zw76")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite?group=xy98zw76")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite/xy98zw76?group=Familie")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite?code=xy98zw76&group=Familie")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://example.com/filmsammlung/invite/xy98-zw76?source=share")
    )
    assertEquals(
      InviteParseResult.Valid("XY98ZW76"),
      InviteDeepLinkParser.parse("https://example.com/#/invite/XY98ZW76")
    )
  }

  @Test
  fun parsesCustomSchemeFallbacks() {
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("app://invite?code=AB12CD34")
    )
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("app://invite/ab12cd34")
    )
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("filmsammlung://join?code=ab12-cd34")
    )
    assertEquals(
      InviteParseResult.Valid("AB12CD34"),
      InviteDeepLinkParser.parse("filmsammlung://invite/AB12CD34")
    )
  }

  @Test
  fun parsesHex32Codes() {
    val hex = "0123456789ABCDEF0123456789abcdef"
    assertEquals(
      InviteParseResult.Valid(hex.lowercase()),
      InviteDeepLinkParser.parse("app://invite?code=$hex")
    )
  }

  @Test
  fun flagsMissingAndMalformedCodes() {
    val missingApp = InviteDeepLinkParser.parse("app://invite")
    assertTrue(missingApp is InviteParseResult.Invalid && missingApp.reason == "missing")

    val missingQuery = InviteDeepLinkParser.parse("https://example.com/filmsammlung.html?code=")
    assertTrue(missingQuery is InviteParseResult.Invalid && missingQuery.reason == "missing")

    val missingPath = InviteDeepLinkParser.parse("https://example.com/invite/")
    assertTrue(missingPath is InviteParseResult.Invalid && missingPath.reason == "missing")

    val missingIndexHtml = InviteDeepLinkParser.parse("https://filmsammlung.github.io/invite/index.html")
    assertTrue(missingIndexHtml is InviteParseResult.Invalid && missingIndexHtml.reason == "missing")

    val malformedShort = InviteDeepLinkParser.parse("app://invite?code=abc")
    assertTrue(malformedShort is InviteParseResult.Invalid && malformedShort.reason == "malformed")

    val malformedChars = InviteDeepLinkParser.parse("https://example.com/invite/bad!code")
    assertTrue(malformedChars is InviteParseResult.Invalid && malformedChars.reason == "malformed")
  }
}
