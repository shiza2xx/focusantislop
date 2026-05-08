// Copyright 2019-2024 Tauri Programme within The Commons Conservancy
// SPDX-License-Identifier: Apache-2.0
// SPDX-License-Identifier: MIT

//! Minimal HTML helpers used by Tauri code generation in this Windows-only app build.

use std::path::Path;

use crate::config::DisabledCspModificationKind;

/// Minimal parsed HTML document wrapper.
#[derive(Debug, Clone)]
pub struct Document {
  html: String,
}

impl Document {
  /// Selects a small subset of selectors needed by `tauri-codegen`.
  pub fn select(&self, selector: &str) -> Vec<Element> {
    if selector == "script:not(:empty)" {
      extract_inline_scripts(&self.html)
    } else {
      Vec::new()
    }
  }
}

/// Minimal selected HTML element wrapper.
#[derive(Debug, Clone)]
pub struct Element {
  text: String,
}

impl Element {
  /// Returns this element's text content.
  pub fn text(&self) -> String {
    self.text.clone()
  }
}

/// Serializes the document to HTML bytes.
pub fn serialize_doc(document: &Document) -> Vec<u8> {
  document.html.as_bytes().to_vec()
}

/// Parses HTML into a lightweight document wrapper.
pub fn parse_doc(html: String) -> Document {
  Document { html }
}

/// No-op nonce injection for this app's dev build.
pub fn inject_nonce_token(
  _document: &Document,
  _dangerous_disable_asset_csp_modification: &DisabledCspModificationKind,
) {
}

/// No-op CSP injection for this app's dev build.
pub fn inject_csp(_document: &Document, _csp: &str) {}

/// No-op script appending for this app's dev build.
pub fn append_script_to_head(_document: &Document, _script: &str) {}

/// No-op isolation script injection for this app's dev build.
pub fn inject_codegen_isolation_script(_document: &Document) {}

/// No-op isolation inlining for this app's dev build.
pub fn inline_isolation(_document: &Document, _dir: &Path) {}

/// Normalize line endings in script content to match what browsers use for CSP hashing.
pub fn normalize_script_for_csp(input: &[u8]) -> Vec<u8> {
  let mut output = Vec::with_capacity(input.len());

  let mut i = 0;
  while i < input.len() {
    match input[i] {
      b'\r' => {
        if i + 1 < input.len() && input[i + 1] == b'\n' {
          output.push(b'\n');
          i += 2;
        } else {
          output.push(b'\n');
          i += 1;
        }
      }
      _ => {
        output.push(input[i]);
        i += 1;
      }
    }
  }

  output
}

fn extract_inline_scripts(html: &str) -> Vec<Element> {
  let lower = html.to_ascii_lowercase();
  let mut scripts = Vec::new();
  let mut offset = 0;

  while let Some(start_rel) = lower[offset..].find("<script") {
    let start = offset + start_rel;
    let Some(tag_end_rel) = lower[start..].find('>') else {
      break;
    };

    let content_start = start + tag_end_rel + 1;
    let Some(end_rel) = lower[content_start..].find("</script>") else {
      break;
    };

    let content_end = content_start + end_rel;
    let text = &html[content_start..content_end];
    if !text.trim().is_empty() {
      scripts.push(Element {
        text: text.to_string(),
      });
    }

    offset = content_end + "</script>".len();
  }

  scripts
}
