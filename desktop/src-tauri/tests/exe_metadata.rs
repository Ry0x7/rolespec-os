//! Regression tests for the desktop exe version metadata.
//!
//! The built exe and installer must carry publisher "Chryypt" with complete
//! version-resource fields, and the semver must agree across Cargo.toml,
//! tauri.conf.json and the root package.json. These tests read the build
//! configuration only (std-only, no Tauri runtime needed) and run under
//! `npm run desktop:test`.

use std::path::PathBuf;

fn manifest_dir() -> PathBuf {
    // Set by Cargo at compile time. The fallback (current dir) lets the same
    // file run standalone via `rustc --test` from this directory.
    option_env!("CARGO_MANIFEST_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

fn read(rel: &str) -> String {
    let path = manifest_dir().join(rel);
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {}: {e}", path.display()))
}

fn json_version(text: &str) -> &str {
    let marker = "\"version\": \"";
    let start = text.find(marker).expect("version field not found") + marker.len();
    let end = text[start..].find('"').expect("closing quote not found") + start;
    &text[start..end]
}

#[test]
fn cargo_toml_carries_full_winres_metadata() {
    let cargo = read("Cargo.toml");
    for required in [
        "[package.metadata.tauri-winres]",
        "CompanyName = \"Chryypt\"",
        "ProductName = \"RoleSpec\"",
        "InternalName = \"RoleSpec\"",
        "OriginalFilename = \"RoleSpec.exe\"",
        "LegalCopyright = \"Copyright © 2026 Chryypt\"",
        "FileDescription = \"RoleSpec OS - a private job-search workspace\"",
        "authors = [\"Chryypt\"]",
    ] {
        assert!(cargo.contains(required), "Cargo.toml missing: {required}");
    }
}

#[test]
fn tauri_bundle_publisher_is_chryypt() {
    let conf = read("tauri.conf.json");
    assert!(
        conf.contains("\"publisher\": \"Chryypt\""),
        "bundle publisher must be Chryypt"
    );
    assert!(
        conf.contains("\"copyright\": \"Copyright © 2026 Chryypt. Personal use only.\""),
        "bundle copyright must name Chryypt"
    );
    assert!(
        conf.contains("Published by Chryypt."),
        "longDescription must name Chryypt"
    );
}

#[test]
fn nsis_company_name_is_chryypt() {
    let hooks = read("installer-hooks.nsh");
    assert!(
        hooks.contains("VIAddVersionKey \"CompanyName\" \"Chryypt\""),
        "installer CompanyName must be Chryypt"
    );
}

#[test]
fn release_workflow_verifies_chryypt_publisher() {
    let workflow = read("../../.github/workflows/desktop.yml");
    assert!(
        workflow.contains("$binary.VersionInfo.CompanyName -ne 'Chryypt'"),
        "desktop.yml must verify CompanyName is Chryypt"
    );
}

#[test]
fn no_stale_publisher_name_anywhere() {
    for rel in [
        "Cargo.toml",
        "tauri.conf.json",
        "installer-hooks.nsh",
        "../../.github/workflows/desktop.yml",
    ] {
        assert!(
            !read(rel).contains("Chryypt Inc"),
            "{rel} still names a different publisher"
        );
    }
}

#[test]
fn version_is_synced_across_manifests() {
    let cargo = read("Cargo.toml");
    let cargo_version_line = cargo
        .lines()
        .find(|line| line.starts_with("version = "))
        .expect("package version not found");
    let cargo_version = cargo_version_line
        .split('"')
        .nth(1)
        .expect("quoted cargo version not found");

    let tauri_version = json_version(&read("tauri.conf.json")).to_string();
    let root_pkg = manifest_dir().join("../../package.json");
    let root_text = std::fs::read_to_string(&root_pkg).expect("root package.json not found");
    let root_version = json_version(&root_text).to_string();

    let parts: Vec<&str> = cargo_version.split('.').collect();
    assert_eq!(parts.len(), 3, "cargo version must be semver X.Y.Z");
    assert!(
        parts.iter().all(|p| p.chars().all(|c| c.is_ascii_digit())),
        "semver parts must be numeric"
    );
    assert_eq!(
        tauri_version, cargo_version,
        "tauri.conf.json version must match Cargo.toml"
    );
    assert_eq!(
        root_version, cargo_version,
        "root package.json version must match Cargo.toml"
    );
}
