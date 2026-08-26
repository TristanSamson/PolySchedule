# PolySchedule

PolySchedule is a browser extension for Google Chrome, Mozilla Firefox, and Chromium-based browsers that transforms the text-based course schedule on the Polytechnique Montréal student portal into an interactive, modern, and structured visual calendar.

---

## Features

- **Visual Weekly Grid**: Replaces raw text tables with an expanded, responsive weekly calendar grid featuring clear hour demarcations and automatic merging of contiguous class periods.
- **Smart Color Palette**: Automatically assigns distinct colors to each course code, with an interactive color picker allowing per-course customization.
- **Alternating Lab Filter**: Filter schedule views by alternating laboratory weeks (All Weeks, Week A / B1, Week B / B2).
- **Conflict Detection**: Automatically detects overlapping course sessions and displays them side-by-side with clear visual conflict indicators.
- **Campus & Room Identification**: Automatically resolves room codes to campus buildings (Lassonde, Main Building, J.-A. Bombardier, Distance learning) and floor levels.
- **Academic Dashboard**: Summarizes total enrolled credits, weekly classroom hours, course lists, and instructor details.
- **iCalendar (.ics) Export**: One-click calendar export compatible with Google Calendar, Apple Calendar, and Microsoft Outlook, complete with exact semester dates, recurring rules, and preserved color metadata.
- **Non-Destructive Classic View**: Seamlessly switch between the modern interface and the untouched original student portal layout at any time.

---

## Installation

Download the latest `polySchedule-v1.0.3.zip` archive from the **Releases** section of this repository.

### Google Chrome / Brave / Microsoft Edge

1. Extract the downloaded `polySchedule-v1.0.3.zip` file to a folder on your computer.
2. Open your browser and navigate to `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** in the top-left corner.
5. Select the extracted folder containing `manifest.json`.
6. Navigate to your student schedule on the [Polytechnique Montréal Student Portal](https://dossieretudiant.polymtl.ca/WebEtudiant7/PresentationHorairePersServlet).

### Mozilla Firefox

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**.
3. Select the downloaded `polySchedule-v1.0.3.zip` archive (or the `manifest.json` file inside the extracted directory).
4. Navigate to your student schedule on the [Polytechnique Montréal Student Portal](https://dossieretudiant.polymtl.ca/WebEtudiant7/PresentationHorairePersServlet).

---

## Local Preview

To test the schedule interface locally without logging into the student portal, open the included preview file in any browser:
- `demo.html`

---

## License

MIT License. Developed for Polytechnique Montréal students.
