# SheetToDashboard

Turn any **3-column Google Sheet** into a private, interactive dashboard for **Freelance Income**, **Daily Household Expenses (Groceries, Food, Utilities)**, or **Habit & Productivity Tracking** — with **zero database**, **zero Drive permissions**, **one-click Hide Numbers**, and **Password-Protected PDFs**.

> **[Try the Live Interactive Demo](https://pankajkukreti.github.io/SheetToDashboard/)** *(Enable GitHub Pages on your fork — switch live between Freelance, Daily Expense, and Habit modes!)*
>
> Looking to search Google Drive folders & see Drive storage sizes? Check out our companion project: **SheetToSearch**.

---

## Why · How · What (The Golden Circle)

* **Why:** Spreadsheets store rows accurately, not answers — and SaaS dashboards charge monthly fees to view your own private data. Everyone deserves clear visual answers stored only inside their own Google Sheet.
* **How:** Open any Google Sheet → **Extensions → Apps Script**, paste **2 files** (`Code.gs` + `Index.html`), and click **Deploy**. No Sheet IDs, no Tab GIDs, and no Drive permissions required.
* **What:** A 3-tab visual dashboard (**Overview**, **Category Reports**, **Patterns & Goals**) with a two-way synced **Checklist** and **Notes**, one-click **Hide Numbers**, and **Password-Protected PDF** exports.

---

## What Each Chart Solves

| Chart | Type | Question It Answers |
| :--- | :--- | :--- |
| **Monthly Totals + Dotted Target** | Stacked Bar + Goal Line | *"Did I cross my monthly income target or household budget yet, and how much is pending?"* |
| **Pace & Running Average** | Trend Line Chart | *"Am I having one lucky month, or is my real monthly average actually rising?"* |
| **Tasks vs Value** | Combo Chart (Bars + Line) | *"Am I doing more work for less, or getting better value per unit/hour?"* |
| **Category & Type Shares** | Donut / Pie Charts | *"Where does 80% of my income, grocery/food spending, or focus go?"* |

---

## Minimum 3-Column Sheet Setup

Your Row 1 needs only **3 columns** (`Month`, `Category`/`Client`/`Habit`, `Amount`/`Price`/`Count`). Optional columns (`Pending`, `Date`, `Type`, `Tasks`, `Notes`) work automatically when added:

| Use Case | Col 1 (`Month`) | Col 2 (`Client` / `Category`) | Col 3 (`Amount` / `Price`) | Optional Columns |
| :--- | :--- | :--- | :--- | :--- |
| **Freelance Studio** | `Dec 2026` | `Northwind Coffee` | `2400` | `Pending`, `Date`, `Type`, `Tasks`, `Notes` |
| **Daily Expenses** | `Dec 2026` | `Groceries`, `Household`, `Food` | `145` | `Date`, `Type` (`Essentials`/`Lifestyle`), `Text` |
| **Habits & Focus** | `Dec 2026` | `Deep Work`, `Workout`, `Reading` | `22` | `Date`, `Type` (`Focus`/`Health`), `Tasks`, `Notes` |

Starter CSVs are included in `/templates/`.

---

## 5-Minute Plug-and-Play Setup

### 1. Connect to Your Google Sheet
1. Create a Google Sheet and import any starter CSV from `/templates/` (`File → Import → Upload`).
2. In that Google Sheet, click **Extensions → Apps Script**.
3. Replace `Code.gs` with the contents of `apps-script/Code.gs`.
4. Click **`+` → HTML**, name it **`Index`**, and paste `apps-script/Index.html`.
5. Click **Deploy → New deployment → Web app**:
   * **Execute as:** `Me`
   * **Who has access:** `Only myself` *(no password setup needed — or choose `Anyone` and add `APP_PASSWORD` in Project Settings → Script Properties)*.
6. Open your Web App URL — your dashboard loads immediately!

*(Optional: Customize `CFG` at the top of `Index.html` for your currency symbol `$ / € / £`, calendar or fiscal year start `fyStart: 1` or `4`, and monthly target.)*

### 2. Enable Your Public GitHub Pages Demo (2 Minutes)
1. Upload this repository to GitHub (keep `index.html` at the root).
2. Go to **Settings → Pages → Build and deployment** → select **`main`** branch and **`/ (root)`** → **Save**.

---

## License
MIT License — free to customize, share, and fork. See [LICENSE](./LICENSE).
