# Visual refresh — landing and workspace

The first phase changes the public landing page, platform dashboard and school workspace frame. It preserves existing text, links, element IDs, event handlers, role checks, data-entry schemas and print templates.

- `public/design/visual-refresh.css` is screen-only. Navy, teal and pale blue are the shared palette. Cairo 700/800 is used for headings; IBM Plex Sans Arabic for reading text. Dense grade-entry tables retain their existing geometry.
- `public/design/visual-refresh.js` decorates existing controls with Lucide SVGs without replacing the controls. Its mutation observer is limited to dashboard/navigation nodes, not entry tables. SVGs are decorative and ignored by assistive technology. Hidden/disabled state remains owned by application modules.
- Tailwind **prebuilt utilities CSS 2.2.19** is served locally for immediate rendering, with the same pinned CSS loaded from jsDelivr after page load as requested. There is no in-browser Tailwind compiler, inline script, or new third-party JavaScript permission. The optional CDN stylesheet uses SRI and cannot block interface readiness. It is inserted before application styles so late loading does not change cascade priority.
- Google Fonts files and Lucide are stored locally, including their licenses, to avoid an external dependency during startup. Lucide is pinned at 0.468.0. Font source metadata is recorded during asset preparation.
- The CSP permits only the exact pinned CDN stylesheet path in addition to existing local styles. Scripts, data connections, forms and frame policies retain their previous restrictions.
- Print documents remain on their original styles; all new utilities/fonts have `media=screen`, and visual overrides are inside `@media screen`.

Validation: `scripts/smoke-visual-refresh.mjs` uses isolated synthetic data, compares all original body text/links/IDs, checks 390/768/1024/1440px widths, verifies CDN success/failure, navigation, student search and restricted roles. The original HTML snapshots needed for comparison are in `output/visual-refresh/before`. The existing application test suite and student-contact report print smoke also pass. One inline-style CSP notice is reproduced unchanged by the original student grid; the new layer introduces no additional notice.

Preparation and integration scripts under `scripts/*visual-refresh*` are one-time development helpers; do not rerun preparation/integration against an already updated checkout. They are not runtime dependencies.

## Student and grade screens

The next local phase extends the screen layer to the student directory and editors, academic search, monthly and term entry, and grade-request comparisons. It adds clearer headings, field contrast, grouped filters and decorative action icons. Existing controls and handlers are retained. Virtual student rows stay 36px, grade column widths stay compact, and the student correction reason/save footer remains visible while the form body scrolls. Only action containers are observed for decoration; grade cells are not observed.

Validation uses synthetic, isolated fixtures: `smoke-student-grade-design.mjs` checks virtualization, search/export, student editor/save visibility, four viewport widths and unchanged print metrics. Monthly arrows, draft restore/approval, month copy, grade comparison and request-status smoke checks pass. The application suite passes 226 tests. This phase changes only `public/design/visual-refresh.css` and `public/design/visual-refresh.js` at runtime; it requires no data migration. Cloud activation completed on December 1, 2026 after the user confirmed their entry was saved and they were ready. Server tests passed, an online database backup was taken, schema 56 remained unchanged, and published assets were verified.

## Unified report center

Reports are organized into two visible tabs: academic and financial. Existing destinations remain internal entries, with compact rows and a return button. The academic grade-entry screen no longer exposes the certificate/report buttons; individual student report printing is available through its own academic report entry. Archive and financial-report navigation are consolidated into the report group. Editing workflows for students, documents, control and finance remain available in their original groups.

Category visibility derives from the user's allowed report entries. Each entry retains its base-role/application checks and custom-profile permission. No permissions or data are migrated. Financial entries expose the implemented account statement and trial balance only; a balance sheet and student-fee report are not implemented by this navigation change.

`smoke-report-center.mjs` covers all eleven academic destinations, both financial entries, back navigation, mobile layout and contacts-only, finance-only and grade-read-only profiles including a denied archive API request. Student-contact print and monthly draft/approval smoke tests and all 226 application tests pass. The user guide follows the new paths.

## Default for all new and changed interfaces

**تنسيق أحمد** and **فلتر أحمد** apply by default. Reuse the current screen components when extending a working layout. For a standard list, load the shared screen stylesheet and use this pattern. The toolbar wraps independently from the scrolling table. Keep controls in the existing permission and keyboard flows.

```html
<div class="ahmed-tools">
  <label>الاسم أو رقم الملف <input type="search" id="lookup"></label>
</div>
<div class="ahmed-table" tabindex="0" role="region" aria-label="نتائج البحث">
  <table>
    <thead><tr><th scope="col">الاسم</th><th scope="col">رقم الملف</th></tr></thead>
    <tbody></tbody>
  </table>
</div>
```

Use the browser helper loaded from `/class-labels.js` or import the server helper from `src/core/ahmed-filter.mjs`. Create the predicate once per query. Pass only fields within the user's authorized view. Separate arguments search each field independently. Join fields explicitly if a phrase should span more than one. Never save a normalized key or use it to link records.

```js
const matches = ahmedMatcher(query);
const visible = authorizedRows.filter(row => matches(row.name, row.file_number));
```

For exact number searches or ranked results, apply `ahmedFilter` to the input and candidates before the existing comparison. Preserve leading zero rules. Ordinary edits, passwords, special identifiers and labels must remain unchanged. Confirm that «فاطمه» matches «فَاطِمَة», «احمد» matches «أحمد» and «٠١٢» matches «۰۱۲». Exercise empty results, long names, mobile scrolling and saved column preferences. Keep the screen defaults out of print and fixed-height virtual grids.
