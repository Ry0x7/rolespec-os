# Career path datasets

RoleSpec ships its own 48-role catalogue (`career-path-seed-2026.11.2`). Titles, requirements and role links are written for this project. **No ESCO or O*NET content is bundled**, and there is no salary data, so `salaryPotential` is `null`.

A local seed isn't a maintained taxonomy. It was chosen because both datasets are large, change between releases and would need an import pipeline. Don't describe the seed as ESCO or O*NET data.

## What was evaluated

| | ESCO | O*NET |
| --- | --- | --- |
| Release | v1.2.1, December 2025 | 31.0, August 2026 |
| Scope | European occupations and skills | US occupational data |
| Licence | Free reuse, Commission Decision 2011/833/EU | Mostly CC BY 4.0 |
| Access | Gated download; API at `ec.europa.eu/esco/api` | Direct downloads; keyed API |
| Watch out for | Link revisions; weak on soft skills | Schema changes; ratings are survey estimates |

In O*NET 31.0 the `skills` table is gone. Use `essential_skills` and `transferable_skills`. ESCO's EUPL 1.2 licence covers its API software, not its data.

An official ESCO to O*NET crosswalk exists (October 2022, targets ESCO 1.1). It maps **occupations only**, so it can't justify a skill-to-skill match. It states no licence, so assume both sources' terms apply. Don't use its unvalidated "related" rows.

## How the local layer works

- `requirements` and `preferred` use local capability keys such as `programming`, never upstream labels.
- Each key has aliases and one learning step. Unknown names are ignored.
- `adjacentIds` and `growthIds` drive recommendations.
- Scoring is deterministic, in `engine.ts`.

## Before adopting upstream data

1. Match skills inside one taxonomy, then bridge by occupation.
2. Weight ESCO `essential` above `optional`. Neither means proficiency.
3. Store concept URI, version, import date and relation type.
4. Treat suppressed O*NET ratings as unknown.
5. Keep salary empty without a licensed, dated, regional source.
6. Add a migration test that fails when files, columns or versions change.
7. Show attribution in the app, not only in docs.

## Required attribution

**ESCO:**

> This service uses the ESCO classification of the European Commission.

Say if the data was modified.

**O*NET:**

> This page includes information from the O*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA.

Link the CC BY 4.0 licence. If modified, add:

> [Your name or company] has modified all or some of this information. USDOL/ETA has not approved, endorsed, or tested these modifications.

Use O*NET® as an adjective, never possessive or plural, and don't imply endorsement. Website and third-party content may have other terms.

**Crosswalk:** credit both, state any filtering and record its date and target versions.

## Sources

- [ESCO versions](https://esco.ec.europa.eu/en/about-esco/escopedia/escopedia/esco-versions)
- [ESCO v1.2.1 release](https://esco.ec.europa.eu/en/news/esco-v121-live)
- [ESCO download](https://esco.ec.europa.eu/en/use-esco/download)
- [ESCO API](https://ec.europa.eu/esco/api/doc/esco_api_doc.html)
- [ESCO FAQ and reuse terms](https://esco.ec.europa.eu/en/about-esco/faq)
- [ESCO datasets](https://esco.ec.europa.eu/en/structure-esco-downloadable-datasets)
- [ESCO to O*NET crosswalk](https://esco.ec.europa.eu/en/about-esco/data-science-and-esco/crosswalk-between-esco-and-onet)
- [O*NET releases](https://www.onetcenter.org/db_releases.html)
- [O*NET database](https://www.onetcenter.org/database.html)
- [O*NET licence](https://www.onetcenter.org/license_db.html)
- [O*NET crosswalks](https://www.onetcenter.org/crosswalks.html)
- [O*NET 31.0 essential skills](https://www.onetcenter.org/dictionary/31.0/mysql/essential_skills.html)
- [Commission Decision 2011/833/EU](https://eur-lex.europa.eu/eli/dec/2011/833/oj)
