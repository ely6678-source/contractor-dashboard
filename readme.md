# Weekly Contractor Report — Operator Guide

This guide covers how to run the **Weekly Contractor Report Dashboard**, publish weekly updates, refresh the Oracle contract key, and distribute the report. No Excel macros or local Access databases are required.

---

## Quick Overview

* **Viewers (Read-Only):** Anyone with access to the dashboard link sees the live KPI cards, **Spend by Chief** table, **Contractor Count** table, interactive charts, and searchable Chief tabs.
* **Operators (Admin Drawer):** Clicking **Admin** (top-left) and entering the administrator password unlocks the slide-out drawer for uploading weekly updates, refreshing the Oracle contract key, and reviewing the audit/churn log.

---

## 1. Weekly Update Routine (Every Week)

1. Open the dashboard URL and click **Admin** in the top-left corner.
2. Enter the administrator password and click **Unlock**.
3. Make sure you are on the **1. Weekly Update (.xlsx)** tab.
4. Set the **Report Date** (defaults to today).
5. Drop or select the weekly Excel attachment (`active contractors on contracts*.xlsx`).
   * *Expected columns:* `Last Name`, `First Name`, `Group`, `Contract Number`, `Company Name`.
6. Review the **Reconciliation & Enrichment Preview**:
   * **Exact Matches:** Contractors whose name and contract match the prior week.
   * **Contract Updates:** Same-name contractors paired with a new contract number.
   * **Added / Removed:** New hires and expired/departed contractors.
   * **Review Flags:** Rows with blank contract numbers or duplicate keys in the Oracle lookup table.
   * *(Optional)* Click **Download Diff CSV** to save a local copy of the weekly churn list.
7. Click **Publish & Archive to D1**.
   * The dashboard updates immediately, saves a snapshot to weekly history (for week-over-week deltas), and logs all added, updated, and removed contractors in the **4. History & Churn** tab.
8. Click **Lock** (or close the drawer) when finished.

---

## 2. Refreshing the Oracle Contract Key (Periodic)

Only run this when obligation figures, contract descriptions, vendors, or Chief assignments change in Oracle/PRISM.

1. Open **Admin** → select the **2. Oracle Key (Key.csv)** tab.
2. Drop or select your exported `Key.csv` (or `.xlsx`).
   * *Expected columns:* `CONTRACT_NUMBER`, `CHIEF`, `Short Description`, `VENDOR`, `FY25 Obligation`, `FY26 Obligation`, `FY27 Obligation`.
3. Verify the parsed row count and FY25–FY27 totals in the preview box.
4. Keep **Immediately re-enrich current active roster with updated obligations & chiefs** checked if you want the live dashboard updated right away.
5. Click **Save Contract Key to D1**.

---

## 3. Distributing the Report

* **Export Multi-Tab `.xlsx`:** Click the green **Export Multi-Tab .xlsx** button in the top header to download `ContractorDatabase_YYYYMMDD.xlsx` containing the `Summary`, `MasterList`, and sorted per-Chief tabs.
* **Email Report:** Click the blue **Email Report** button to open a pre-addressed Outlook draft (`Mukesh.Patel@ssa.gov`, CC `Jennifer.DuBois@ssa.gov; Lindsay.Antonelli@ssa.gov`) with the live dashboard link included. Attach the exported `.xlsx` if recipients need a spreadsheet copy.

---

## 4. Using the Dashboard & Viewing Exceptions

* **Filter by Chief:** Click any Chief row in the **Spend by Chief** or **Contractor Count** tables, or click any Chief tab above the roster grid (e.g., `CIO`, `DA`, `FM`, `SDE`, `OTHER AGENCY`).
* **Inspect Review Flags:** Use the **All Funding Sources** dropdown above the roster grid and select **Review / Exceptions** to view blank contracts or duplicate-key rows highlighted in amber.
* **Readable Spend Chart:** Check **Exclude CIO** on the **Obligations by Chief (FY25–FY27)** chart to zoom in on smaller Chiefs.
* **Unique Spend Rows Only:** Check **Unique Spend Rows Only (Helper)** above the roster grid to view the exact deduplicated rows counted toward FY25–FY27 obligation totals.

---

## 5. One-Time Initial Seed (New Environments Only)

If setting up a fresh database for the first time:

1. Upload `Key.csv` in **2. Oracle Key (Key.csv)** first.
2. Go to **3. Initial Seed**, enter the baseline report date and optional initial SSA delta badge, upload your baseline `MasterList.csv`, and click **Seed Baseline Roster to D1**.

---

## Troubleshooting

* **"Invalid administrator password":** Confirm the password matches the `ADMIN_SECRET` value configured in Cloudflare Pages (**Settings → Environment variables**).
* **"D1 database binding 'DB' is missing":** Confirm Cloudflare Pages has a D1 binding named `DB` (uppercase) pointing to `contractor-db` under **Production**, then retry the latest deployment.
* **Missing or blank obligations after a weekly upload:** Confirm `Key.csv` has been uploaded in **2. Oracle Key (Key.csv)** and shows a non-zero contract count in the top header.