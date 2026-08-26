/**
 * PolySchedule | Modern Firefox Extension for Polytechnique Montréal Student Portal
 * Target: https://dossieretudiant.polymtl.ca/WebEtudiant7/PresentationHorairePersServlet
 */

(function () {
  'use strict';

  // Prevent duplicate execution
  if (window.__polyScheduleLoaded) {
    console.log('[PolySchedule] Script already active, skipping re-init.');
    return;
  }
  window.__polyScheduleLoaded = true;

  console.log('[PolySchedule] Starting PolySchedule extension...');

  /* ==========================================================================
     1. CONSTANTS & CONFIGURATION
     ========================================================================== */

  // A Polytechnique period is named "HHhMM" and lasts one hour. The portal emits
  // whichever periods a student is actually registered for — evening labs run on
  // 19h00 / 20h00 / 21h00, which overlap the regular 18h45 and 19h45 slots — so the
  // timeline is derived from the page instead of matched against a fixed list.
  // These names are only the fallback used when no schedule table is present.
  const DEFAULT_PERIOD_NAMES = [
    '08h30', '09h30', '10h30', '11h30', '12h45', '13h45',
    '14h45', '15h45', '16h45', '17h45', '18h45', '19h45'
  ];

  const PERIOD_DURATION_MIN = 60;
  const SLOT_HEIGHT = 56; // px per hour row; mirrors --poly-slot-height in content.css

  // Polytechnique's midday break falls between the 11h30 period (ends 12:30) and
  // the 12h45 period (starts 12:45): a 15-minute gap in the period grid. A session
  // spanning it (e.g. a 3-hour lab) is still one continuous course, not two — but
  // those 15 minutes are never taught, so they must not count toward its duration
  // (that's computed separately as period-count × 60 min, see the merge loop below).
  // This tolerance only governs whether two rows are treated as the same session.
  const MERGE_GAP_TOLERANCE_MIN = 15;

  function parsePeriodName(rawName) {
    const match = String(rawName || '').trim().match(/^(\d{1,2})\s*[hH:]\s*(\d{2})$/);
    if (!match) return null;
    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    if (hours > 23 || minutes > 59) return null;
    const startMin = hours * 60 + minutes;
    return {
      name: `${String(hours).padStart(2, '0')}h${match[2]}`,
      startMin,
      endMin: startMin + PERIOD_DURATION_MIN
    };
  }

  function minutesToTime(totalMinutes) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // Hour-aligned rows wide enough to contain every period found on the page.
  function buildTimeline(periods) {
    const usable = (periods && periods.length > 0)
      ? periods
      : DEFAULT_PERIOD_NAMES.map(parsePeriodName);

    const startMin = Math.floor(Math.min(...usable.map(p => p.startMin)) / 60) * 60;
    const endMin = Math.ceil(Math.max(...usable.map(p => p.endMin)) / 60) * 60;

    const rows = [];
    for (let m = startMin; m < endMin; m += 60) {
      rows.push({ startMin: m, endMin: m + 60 });
    }

    return { startMin, endMin, rows, height: rows.length * SLOT_HEIGHT };
  }

  const ALL_DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const DAY_SHORT_LABELS = {
    'Lundi': 'Lun',
    'Mardi': 'Mar',
    'Mercredi': 'Mer',
    'Jeudi': 'Jeu',
    'Vendredi': 'Ven',
    'Samedi': 'Sam',
    'Dimanche': 'Dim'
  };

  // Modern vibrant default color palette
  const DEFAULT_PALETTE = [
    { bg: '#3B82F6', text: '#ffffff', border: '#2563eb' }, // Blue
    { bg: '#10B981', text: '#ffffff', border: '#059669' }, // Emerald
    { bg: '#F59E0B', text: '#ffffff', border: '#d97706' }, // Amber
    { bg: '#8B5CF6', text: '#ffffff', border: '#7c3aed' }, // Purple
    { bg: '#EC4899', text: '#ffffff', border: '#db2777' }, // Pink
    { bg: '#06B6D4', text: '#ffffff', border: '#0891b2' }, // Cyan
    { bg: '#F97316', text: '#ffffff', border: '#ea580c' }, // Orange
    { bg: '#14B8A6', text: '#ffffff', border: '#0d9488' }, // Teal
    { bg: '#C53030', text: '#ffffff', border: '#991b1b' }, // Poly Red
    { bg: '#6366F1', text: '#ffffff', border: '#4f46e5' }, // Indigo
    { bg: '#84CC16', text: '#ffffff', border: '#65a30d' }, // Lime
  ];

  /* ==========================================================================
     2. BUILDING / ROOM KNOWLEDGE BASE
     ========================================================================== */

  function getBuildingInfo(roomCode) {
    if (!roomCode) return { building: 'Polytechnique Montréal', floor: 'À déterminer', room: '', isOnline: false, icon: '📍' };
    const clean = roomCode.trim().toUpperCase();

    if (clean.startsWith('DISTANCE') || clean.includes('DISTANCE')) {
      return {
        building: 'Formation à distance',
        floor: 'En ligne synchrone (Teams/Zoom)',
        room: clean,
        isOnline: true,
        icon: '💻'
      };
    }
    if (clean === 'INTERNET' || clean.includes('INTERNET') || clean.includes('EN LIGNE')) {
      return {
        building: 'Formation en ligne',
        floor: 'Asynchrone (Moodle / StudiUM)',
        room: clean,
        isOnline: true,
        icon: '🌐'
      };
    }

    let building = 'Pavillon Principal';
    let floor = '';
    let icon = '🏛️';

    if (clean.startsWith('L-') || clean.startsWith('L')) {
      building = 'Pavillon Lassonde';
      icon = '🏢';
      const numMatch = clean.match(/L-?(\d)(\d{3})/);
      if (numMatch) floor = `${numMatch[1]}e étage`;
    } else if (clean.startsWith('M-') || clean.startsWith('M')) {
      building = 'Pavillon Principal (Aile M)';
      icon = '🏛️';
      const numMatch = clean.match(/M-?(\d)(\d{3})/);
      if (numMatch) floor = `${numMatch[1]}er étage` === '1er étage' ? '1er étage' : `${numMatch[1]}e étage`;
    } else if (clean.startsWith('B-') || clean.startsWith('B')) {
      building = 'Pavillon Principal (Aile B)';
      icon = '🏛️';
      const numMatch = clean.match(/B-?(\d)(\d{2,3})/);
      if (numMatch) floor = `${numMatch[1]}e étage`;
    } else if (clean.startsWith('A-') || clean.startsWith('C-') || clean.startsWith('D-')) {
      const aile = clean.charAt(0);
      building = `Pavillon Principal (Aile ${aile})`;
      icon = '🏛️';
      const numMatch = clean.match(/[A-Z]-?(\d)(\d{2,3})/);
      if (numMatch) floor = `${numMatch[1]}e étage`;
    } else if (clean.startsWith('J-') || clean.startsWith('J')) {
      building = 'Pavillon J.-Armand-Bombardier';
      icon = '🔬';
      const numMatch = clean.match(/J-?(\d)(\d{3})/);
      if (numMatch) floor = `${numMatch[1]}e étage`;
    }

    return {
      building,
      floor: floor || 'Étage selon local',
      room: clean,
      isOnline: false,
      icon
    };
  }

  /* ==========================================================================
     3. PARSER MODULE: EXTRACT DATA FROM DOM
     ========================================================================== */

  function parsePage() {
    console.log('[PolySchedule] Parsing page DOM...');

    // Extract semester info
    let termText = '';
    const colRight = document.querySelector('.colSoustitreDroite');
    if (colRight) {
      termText = colRight.textContent.replace(/Trimestre\s*:/i, '').trim();
    }
    if (!termText) {
      const bodyText = document.body ? document.body.textContent : '';
      const m = bodyText.match(/Trimestre\s*:\s*([a-zA-Z0-9\s]+)/i);
      if (m) termText = m[1].trim();
    }

    // Extract program info
    let programText = '';
    const progH2 = document.querySelector('h2.sousTitre');
    if (progH2) {
      programText = progH2.textContent.trim();
    }

    // Extract Course List (from wrapperPourListeCoursResume)
    const courses = {};
    const resumeWrapper = document.querySelector('.wrapperPourListeCoursResume');
    if (resumeWrapper) {
      const rows = resumeWrapper.querySelectorAll('.row');
      rows.forEach(row => {
        const data = {};
        const cols = row.querySelectorAll('.columns');
        cols.forEach(col => {
          const lbl = col.querySelector('label');
          const em = col.querySelector('.inputEmulator');
          if (!lbl || !em) return;

          const l = lbl.textContent.trim();
          const emClone = em.cloneNode(true);
          emClone.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
          const fullText = emClone.textContent.trim();

          if (l.includes('Sigle')) {
            data.sigle = fullText;
          } else if (l.includes('Intitulé') || l.includes('Intitule')) {
            const lines = fullText.split('\n').map(s => s.trim()).filter(Boolean);
            data.title = lines[0] || fullText;
            data.teachers = lines.slice(1);
          } else if (l.includes('théorique') || l.includes('theorique')) {
            data.groupeTheo = fullText;
          } else if (l.includes('laboratoire')) {
            data.groupeLab = fullText;
          } else if (l.includes('Crédits') || l.includes('Credits')) {
            data.credits = parseFloat(fullText) || fullText;
          }
        });

        if (data.sigle && data.sigle.match(/[A-Z]{3,4}\d{4}/)) {
          courses[data.sigle] = data;
        }
      });
    }

    // Extract Schedule Slots (from wrapperPourListeCoursActuels)
    const rawSlots = [];
    const foundPeriods = new Map();
    const scheduleWrapper = document.querySelector('.wrapperPourListeCoursActuels');

    if (scheduleWrapper) {
      const rows = scheduleWrapper.querySelectorAll('.row');
      rows.forEach(row => {
        const cols = Array.from(row.children).filter(c => c.classList && c.classList.contains('columns'));
        if (cols.length < 2) return;

        const periodEl = cols[0].querySelector('.inputEmulator');
        if (!periodEl) return;
        const period = parsePeriodName(periodEl.textContent);
        if (!period) return;
        if (!foundPeriods.has(period.name)) foundPeriods.set(period.name, period);

        for (let i = 1; i < cols.length; i++) {
          const col = cols[i];
          const dayLabel = col.querySelector('label');
          if (!dayLabel) continue;
          const dayName = dayLabel.textContent.trim();
          if (!ALL_DAYS.includes(dayName)) continue;

          const hasRedFont = col.querySelector('font[color="#FF0000"], font[color="red"]') !== null;
          const emulators = Array.from(col.querySelectorAll('.inputEmulator')).filter(e => e.textContent.trim().length > 0);

          emulators.forEach(em => {
            const emClone = em.cloneNode(true);
            emClone.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
            const rawText = emClone.textContent.trim();
            if (!rawText) return;

            const lines = rawText.split('\n').map(s => s.trim()).filter(Boolean);
            const firstLine = lines[0] || '';

            const match = firstLine.match(/^([A-Z]{3,4}\d{4}[A-Z]?)\s*(?:\((\d+)\))?\s*(.*)$/i);
            const sigle = match ? match[1].toUpperCase() : firstLine;
            const groupe = match && match[2] ? match[2] : '';
            const room = match && match[3] ? match[3].trim() : '';

            const extraText = lines.slice(1).join(' ');
            const combinedText = rawText;

            let type = 'Cours';
            if (combinedText.includes('Lab') || extraText.includes('Lab')) {
              type = 'Laboratoire';
            }

            let frequency = 'hebdo';
            if (combinedText.includes('(B1)') || combinedText.includes('sem. (B1)')) {
              frequency = 'B1';
            } else if (combinedText.includes('(B2)') || combinedText.includes('sem. (B2)')) {
              frequency = 'B2';
            } else if (combinedText.includes('Hebdo')) {
              frequency = 'hebdo';
            }

            rawSlots.push({
              day: dayName,
              periodName: period.name,
              startMin: period.startMin,
              endMin: period.endMin,
              sigle,
              groupe,
              room,
              type,
              frequency,
              rawText,
              isCellConflict: hasRedFont || emulators.length > 1
            });
          });
        }
      });
    }

    // Merge contiguous slots into unified multi-hour blocks
    const mergedBlocks = [];
    const sortedSlots = [...rawSlots].sort((a, b) => {
      const dayDiff = ALL_DAYS.indexOf(a.day) - ALL_DAYS.indexOf(b.day);
      if (dayDiff !== 0) return dayDiff;
      return a.startMin - b.startMin;
    });

    sortedSlots.forEach(slot => {
      let matched = null;
      for (const b of mergedBlocks) {
        const lastSlot = b.slots[b.slots.length - 1];
        const sameRoom = b.room === slot.room || !b.room || !slot.room;
        if (
          b.day === slot.day &&
          b.sigle === slot.sigle &&
          b.frequency === slot.frequency &&
          sameRoom &&
          slot.startMin >= lastSlot.endMin &&
          slot.startMin - lastSlot.endMin <= MERGE_GAP_TOLERANCE_MIN
        ) {
          matched = b;
          break;
        }
      }

      if (matched) {
        matched.slots.push(slot);
        // The lunch-gap bridge is never real class time: duration is period
        // count × 60 min from the block's own start, not the wall-clock span
        // to the last row's literal boundary.
        matched.endMin = matched.startMin + matched.slots.length * PERIOD_DURATION_MIN;
        matched.endTime = minutesToTime(matched.endMin);
        if (matched.type !== slot.type) {
          matched.type = 'Cours / Lab';
        }
        if (!matched.room && slot.room) matched.room = slot.room;
        if (!matched.groupe && slot.groupe) matched.groupe = slot.groupe;
        if (slot.isCellConflict) matched.isConflict = true;
      } else {
        const endMin = slot.startMin + PERIOD_DURATION_MIN;
        mergedBlocks.push({
          id: `block-${slot.sigle}-${slot.day}-${slot.startMin}-${Math.random().toString(36).substr(2, 5)}`,
          day: slot.day,
          sigle: slot.sigle,
          groupe: slot.groupe,
          room: slot.room,
          type: slot.type,
          frequency: slot.frequency,
          startMin: slot.startMin,
          endMin,
          startTime: minutesToTime(slot.startMin),
          endTime: minutesToTime(endMin),
          slots: [slot],
          isConflict: slot.isCellConflict
        });
      }
    });

    // Detect overlap conflicts across merged blocks
    const conflicts = [];
    for (let i = 0; i < mergedBlocks.length; i++) {
      for (let j = i + 1; j < mergedBlocks.length; j++) {
        const b1 = mergedBlocks[i];
        const b2 = mergedBlocks[j];

        if (b1.day !== b2.day) continue;

        const frequencyClash =
          b1.frequency === 'hebdo' ||
          b2.frequency === 'hebdo' ||
          b1.frequency === b2.frequency;

        if (!frequencyClash) continue;

        const overlaps = b1.startMin < b2.endMin && b2.startMin < b1.endMin;
        if (overlaps) {
          b1.isConflict = true;
          b2.isConflict = true;
          b1.conflictsWith = b1.conflictsWith || [];
          b1.conflictsWith.push(b2.sigle);
          b2.conflictsWith = b2.conflictsWith || [];
          b2.conflictsWith.push(b1.sigle);

          const conflictKey = [b1.sigle, b2.sigle].sort().join(' vs ') + ` (${b1.day})`;
          if (!conflicts.some(c => c.key === conflictKey)) {
            conflicts.push({
              key: conflictKey,
              course1: b1.sigle,
              course2: b2.sigle,
              day: b1.day,
              time: `${b1.startTime} - ${b1.endTime}`
            });
          }
        }
      }
    }

    // Attach course sessions
    Object.keys(courses).forEach(sigle => {
      courses[sigle].sessions = mergedBlocks.filter(b => b.sigle === sigle);
    });

    mergedBlocks.forEach(b => {
      if (!courses[b.sigle]) {
        courses[b.sigle] = {
          sigle: b.sigle,
          title: b.sigle,
          teachers: [],
          groupeTheo: b.type === 'Cours' ? b.groupe : '',
          groupeLab: b.type === 'Laboratoire' ? b.groupe : '',
          credits: 0,
          sessions: [b]
        };
      }
    });

    let totalCredits = 0;
    Object.values(courses).forEach(c => {
      if (typeof c.credits === 'number') totalCredits += c.credits;
    });

    const hasWeekendClasses = mergedBlocks.some(b => b.day === 'Samedi' || b.day === 'Dimanche');

    return {
      term: termText || 'Automne 2026',
      program: programText || 'Polytechnique Montréal',
      courses,
      blocks: mergedBlocks,
      conflicts,
      timeline: buildTimeline([...foundPeriods.values()]),
      stats: {
        totalCredits,
        courseCount: Object.keys(courses).length,
        totalHours: mergedBlocks.reduce((acc, b) => acc + (b.endMin - b.startMin) / 60, 0),
        conflictCount: conflicts.length,
        hasWeekend: hasWeekendClasses
      }
    };
  }

  /* ==========================================================================
     4. STATE MANAGEMENT & STORAGE
     ========================================================================== */

  const STATE = {
    view: 'modern',
    weekFilter: 'all',
    customColors: {},
    parsedData: null
  };

  async function loadState() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        const stored = await new Promise(resolve => chrome.storage.local.get(['polyScheduleState'], resolve));
        if (stored && stored.polyScheduleState) {
          Object.assign(STATE, stored.polyScheduleState);
        }
      } else {
        const local = localStorage.getItem('polyScheduleState');
        if (local) Object.assign(STATE, JSON.parse(local));
      }
    } catch (e) {
      console.warn('[PolySchedule] Storage read failed:', e);
    }
  }

  function saveState() {
    try {
      const dataToSave = {
        view: STATE.view,
        weekFilter: STATE.weekFilter,
        customColors: STATE.customColors
      };
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ polyScheduleState: dataToSave });
      }
      localStorage.setItem('polyScheduleState', JSON.stringify(dataToSave));
    } catch (e) {
      console.warn('[PolySchedule] Storage save failed:', e);
    }
  }

  function getCourseColor(sigle) {
    if (STATE.customColors[sigle]) {
      return {
        bg: STATE.customColors[sigle],
        text: '#ffffff',
        border: STATE.customColors[sigle]
      };
    }
    const courseKeys = Object.keys(STATE.parsedData.courses).sort();
    const index = courseKeys.indexOf(sigle);
    const colorIdx = (index >= 0 ? index : Math.abs(sigle.split('').reduce((a, c) => a + c.charCodeAt(0), 0))) % DEFAULT_PALETTE.length;
    return DEFAULT_PALETTE[colorIdx];
  }

  /* ==========================================================================
     5. UI RENDERER & INTERACTION
     ========================================================================== */

  function createEl(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (val == null) continue;
      if (key === 'className' || key === 'class') {
        el.className = val;
      } else if (key === 'style' && typeof val === 'object') {
        Object.assign(el.style, val);
      } else if (key === 'style' && typeof val === 'string') {
        el.style.cssText = val;
      } else if (key === 'title') {
        el.title = val;
      } else if (key === 'id') {
        el.id = val;
      } else if (key === 'type') {
        el.type = val;
      } else if (key === 'dataset' && typeof val === 'object') {
        Object.assign(el.dataset, val);
      } else if (key.startsWith('data-')) {
        el.setAttribute(key, val);
      } else if (key.startsWith('on') && typeof val === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), val);
      } else {
        el.setAttribute(key, val);
      }
    }
    const appendChildRecursively = (child) => {
      if (child == null || child === false) return;
      if (Array.isArray(child)) {
        child.forEach(appendChildRecursively);
      } else if (child instanceof Node) {
        el.appendChild(child);
      } else {
        el.appendChild(document.createTextNode(String(child)));
      }
    };
    children.forEach(appendChildRecursively);
    return el;
  }

  function createSvgIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11zM7 11h5v5H7z');
    svg.appendChild(path);
    return svg;
  }

  function renderUI() {
    const data = STATE.parsedData;
    if (!data) return;

    let root = document.getElementById('polyschedule-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'polyschedule-root';

      const resumeWrapper = document.querySelector('.wrapperPourListeCoursResume');
      const scheduleWrapper = document.querySelector('.wrapperPourListeCoursActuels');
      const container = document.querySelector('.container') || document.body;

      if (resumeWrapper && resumeWrapper.parentNode) {
        resumeWrapper.parentNode.insertBefore(root, resumeWrapper);
      } else if (scheduleWrapper && scheduleWrapper.parentNode) {
        scheduleWrapper.parentNode.insertBefore(root, scheduleWrapper);
      } else {
        container.insertBefore(root, container.firstChild);
      }
    }

    const activeDays = data.stats.hasWeekend ? ALL_DAYS : ALL_DAYS.slice(0, 5);
    const timeline = data.timeline || buildTimeline([]);

    // Header & Controls
    const header = createEl('header', { class: 'ps-header' },
      createEl('div', { class: 'ps-title-area' },
        createEl('div', { class: 'ps-logo-badge' }, createSvgIcon()),
        createEl('div', { class: 'ps-title-text' },
          createEl('h1', {}, 'PolySchedule'),
          createEl('p', { class: 'ps-subtitle' }, `${data.term} • ${data.program}`)
        )
      ),
      createEl('div', { class: 'ps-controls' },
        createEl('div', { class: 'ps-btn-group', title: "Filtrer selon l'alternance des laboratoires" },
          createEl('button', { type: 'button', class: `ps-btn-tab ${STATE.weekFilter === 'all' ? 'active' : ''}`, 'data-action': 'filter-week', 'data-week': 'all' }, '🌟 Toutes'),
          createEl('button', { type: 'button', class: `ps-btn-tab ${STATE.weekFilter === 'A' ? 'active' : ''}`, 'data-action': 'filter-week', 'data-week': 'A' }, '🅰️ Semaine A (B1)'),
          createEl('button', { type: 'button', class: `ps-btn-tab ${STATE.weekFilter === 'B' ? 'active' : ''}`, 'data-action': 'filter-week', 'data-week': 'B' }, '🅱️ Semaine B (B2)')
        ),
        createEl('button', { type: 'button', class: 'ps-btn ps-btn-primary', id: 'ps-view-toggle', title: 'Basculer vers la vue classique' },
          STATE.view === 'modern' ? '📋 Vue Classique' : '✨ Vue Moderne'
        ),
        createEl('button', { type: 'button', class: 'ps-btn', id: 'ps-export-ics', title: 'Exporter au format iCalendar (.ics) pour Google / Apple Calendar' },
          '📥 Exporter .ics'
        )
      )
    );

    // Conflicts Alert Banner
    let alertBanner = null;
    if (data.conflicts.length > 0) {
      const conflictDetails = createEl('div', { class: 'ps-alert-details' });
      data.conflicts.forEach((c, idx) => {
        if (idx > 0) conflictDetails.appendChild(document.createElement('br'));
        const line = createEl('span', {},
          '• ',
          createEl('strong', {}, c.course1),
          ' et ',
          createEl('strong', {}, c.course2),
          ` le ${c.day} (${c.time})`
        );
        conflictDetails.appendChild(line);
      });

      alertBanner = createEl('div', { class: 'ps-alert-banner' },
        createEl('div', { class: 'ps-alert-content' },
          createEl('span', { class: 'ps-alert-icon' }, '⚠️'),
          createEl('div', {},
            createEl('strong', {}, `${data.conflicts.length} Conflit(s) d'horaire détecté(s) :`),
            conflictDetails
          )
        )
      );
    }

    // Statistics Dashboard Row
    const statsGrid = createEl('div', { class: 'ps-stats-grid' },
      createEl('div', { class: 'ps-stat-card' },
        createEl('div', { class: 'ps-stat-icon' }, '🎓'),
        createEl('div', {},
          createEl('div', { class: 'ps-stat-val' }, data.stats.totalCredits.toFixed(1)),
          createEl('div', { class: 'ps-stat-lbl' }, 'Crédits inscrits')
        )
      ),
      createEl('div', { class: 'ps-stat-card' },
        createEl('div', { class: 'ps-stat-icon' }, '📚'),
        createEl('div', {},
          createEl('div', { class: 'ps-stat-val' }, String(data.stats.courseCount)),
          createEl('div', { class: 'ps-stat-lbl' }, 'Cours au trimestre')
        )
      ),
      createEl('div', { class: 'ps-stat-card' },
        createEl('div', { class: 'ps-stat-icon' }, '⏱️'),
        createEl('div', {},
          createEl('div', { class: 'ps-stat-val' }, `${data.stats.totalHours}h / sem`),
          createEl('div', { class: 'ps-stat-lbl' }, 'Heures en classe')
        )
      ),
      createEl('div', { class: 'ps-stat-card' },
        createEl('div', { class: 'ps-stat-icon' }, data.stats.conflictCount > 0 ? '⚠️' : '✅'),
        createEl('div', {},
          createEl('div', { class: 'ps-stat-val' }, String(data.stats.conflictCount)),
          createEl('div', { class: 'ps-stat-lbl' }, "Conflits d'horaire")
        )
      )
    );

    // Weekly Schedule Calendar View
    const weekLabel = STATE.weekFilter === 'all' ? 'Toutes les semaines' : STATE.weekFilter === 'A' ? 'Semaine A (B1)' : 'Semaine B (B2)';

    const gridHeader = createEl('div', {
      class: 'ps-grid-header',
      style: `grid-column: 1 / -1; grid-template-columns: var(--poly-grid-time-w) repeat(${activeDays.length}, 1fr);`
    },
      createEl('div', { class: 'ps-day-header-cell', style: 'background:var(--poly-surface-2);' },
        createEl('span', {}, 'Période')
      ),
      ...activeDays.map(d =>
        createEl('div', { class: 'ps-day-header-cell' },
          createEl('span', { class: 'ps-day-name' }, d),
          createEl('span', { class: 'ps-day-sub' }, DAY_SHORT_LABELS[d] || '')
        )
      )
    );

    const timeColumn = createEl('div', { class: 'ps-time-column', style: `height:${timeline.height}px;` },
      ...timeline.rows.map(r =>
        createEl('div', { class: 'ps-time-cell' },
          createEl('span', { class: 'ps-time-start' }, minutesToTime(r.startMin)),
          createEl('span', { class: 'ps-time-end' }, minutesToTime(r.endMin))
        )
      )
    );

    const dayColumns = activeDays.map(day =>
      createEl('div', { class: 'ps-day-column', 'data-day': day, style: `height:${timeline.height}px;` },
        ...timeline.rows.map(() => createEl('div', { class: 'ps-slot-bg-row' })),
        createEl('div', { class: 'ps-day-events', id: `ps-events-day-${day}` })
      )
    );

    const gridBody = createEl('div', {
      class: 'ps-grid-body',
      style: `grid-column: 1 / -1; grid-template-columns: var(--poly-grid-time-w) repeat(${activeDays.length}, 1fr);`
    },
      timeColumn,
      ...dayColumns
    );

    const calendarSection = createEl('section', { class: 'ps-calendar-card' },
      createEl('div', { class: 'ps-calendar-header-bar' },
        createEl('h2', { class: 'ps-calendar-title' },
          '🗓️ Grille Hebdomadaire ',
          createEl('span', { style: 'font-size:12px; font-weight:normal; color:var(--poly-text-muted);' }, `(${weekLabel})`)
        ),
        createEl('span', { style: 'font-size:12px; color:var(--poly-text-muted);' }, 'Cliquez sur un cours pour voir les détails')
      ),
      createEl('div', { class: 'ps-calendar-wrapper' },
        createEl('div', {
          class: 'ps-grid-table',
          style: `grid-template-columns: var(--poly-grid-time-w) repeat(${activeDays.length}, 1fr);`
        },
          gridHeader,
          gridBody
        )
      )
    );

    // Courses List Cards Section
    const coursesCount = Object.keys(data.courses).length;
    const coursesSection = createEl('section', { class: 'ps-courses-section' },
      createEl('h2', { class: 'ps-section-title' }, `📋 Sommaire des cours inscrits (${coursesCount})`),
      createEl('div', { class: 'ps-courses-grid' },
        ...Object.values(data.courses).map(c => renderCourseCard(c))
      )
    );

    const modalContainer = createEl('div', { id: 'ps-modal-container' });

    root.replaceChildren(
      header,
      ...(alertBanner ? [alertBanner] : []),
      statsGrid,
      calendarSection,
      coursesSection,
      modalContainer
    );

    // Render Event Blocks inside each day column
    renderGridEventBlocks(activeDays);

    // Bind Event Listeners
    bindUIEvents();

    // Apply visibility of original vs modern
    toggleViewVisibility();
  }

  function renderCourseCard(course) {
    const color = getCourseColor(course.sigle);
    const teachersStr = course.teachers && course.teachers.length > 0
      ? course.teachers.join(', ')
      : 'Enseignant non spécifié';

    const sessions = course.sessions || [];

    const sessionPills = sessions.map(s => {
      const bInfo = getBuildingInfo(s.room);
      const rightChildren = [`${bInfo.icon} ${s.room}`];
      if (s.frequency === 'B1') {
        rightChildren.push(' ', createEl('span', { style: 'color:#d97706;font-weight:700;' }, '[Sem. A]'));
      } else if (s.frequency === 'B2') {
        rightChildren.push(' ', createEl('span', { style: 'color:#8b5cf6;font-weight:700;' }, '[Sem. B]'));
      }

      return createEl('div', { class: 'ps-session-pill' },
        createEl('span', {},
          createEl('strong', {}, s.day),
          ` ${s.startTime}–${s.endTime} (${s.type})`
        ),
        createEl('span', {}, ...rightChildren)
      );
    });

    return createEl('div', { class: 'ps-course-card', 'data-sigle': course.sigle },
      createEl('div', { class: 'ps-course-card-accent', style: `background:${color.bg};` }),
      createEl('div', {},
        createEl('div', { class: 'ps-course-card-header' },
          createEl('div', { class: 'ps-course-header-left' },
            createEl('span', {
              class: 'ps-course-color-swatch',
              style: `background:${color.bg};`,
              title: 'Changer la couleur',
              'data-action': 'pick-color',
              'data-sigle': course.sigle
            }),
            createEl('span', { class: 'ps-course-sigle' }, course.sigle)
          ),
          createEl('span', { class: 'ps-course-credits' }, course.credits ? `${course.credits} cr.` : '—')
        ),
        createEl('div', { class: 'ps-course-name' }, course.title || course.sigle)
      ),
      createEl('div', { class: 'ps-course-details' },
        createEl('div', { class: 'ps-course-detail-row' },
          createEl('span', {}, 'Gr. Théorie : ', createEl('strong', {}, course.groupeTheo || '—')),
          createEl('span', {}, 'Gr. Labo : ', createEl('strong', {}, course.groupeLab || '—'))
        ),
        createEl('div', { class: 'ps-course-teachers' },
          createEl('span', {}, `👤 ${teachersStr}`)
        ),
        createEl('div', { class: 'ps-sessions-list' }, ...sessionPills)
      )
    );
  }

  function renderGridEventBlocks(activeDays) {
    const timeline = STATE.parsedData.timeline || buildTimeline([]);
    const pxPerMin = SLOT_HEIGHT / 60;

    activeDays.forEach(day => {
      const dayContainer = document.getElementById(`ps-events-day-${day}`);
      if (!dayContainer) return;
      dayContainer.replaceChildren();

      const rawDayBlocks = STATE.parsedData.blocks.filter(b => b.day === day);
      if (rawDayBlocks.length === 0) return;

      const sorted = [...rawDayBlocks].sort((a, b) => {
        if (a.startMin !== b.startMin) return a.startMin - b.startMin;
        return (b.endMin - b.startMin) - (a.endMin - a.startMin);
      });

      const clusters = [];
      let currentCluster = [];
      let clusterEnd = -1;

      sorted.forEach(b => {
        if (currentCluster.length === 0) {
          currentCluster.push(b);
          clusterEnd = b.endMin;
        } else {
          if (b.startMin < clusterEnd) {
            currentCluster.push(b);
            clusterEnd = Math.max(clusterEnd, b.endMin);
          } else {
            clusters.push(currentCluster);
            currentCluster = [b];
            clusterEnd = b.endMin;
          }
        }
      });
      if (currentCluster.length > 0) clusters.push(currentCluster);

      clusters.forEach(cluster => {
        const tracks = [];
        cluster.forEach(b => {
          let placed = false;
          for (let t = 0; t < tracks.length; t++) {
            const lastInTrack = tracks[t][tracks[t].length - 1];
            if (lastInTrack.endMin <= b.startMin) {
              tracks[t].push(b);
              b.colIndex = t;
              placed = true;
              break;
            }
          }
          if (!placed) {
            tracks.push([b]);
            b.colIndex = tracks.length - 1;
          }
        });

        const totalCols = tracks.length;

        cluster.forEach(block => {
          let isDimmed = false;
          let isHidden = false;
          if (STATE.weekFilter === 'A') {
            if (block.frequency === 'B2') isDimmed = true;
          } else if (STATE.weekFilter === 'B') {
            if (block.frequency === 'B1') isDimmed = true;
          }

          const top = (block.startMin - timeline.startMin) * pxPerMin + 2;
          const height = (block.endMin - block.startMin) * pxPerMin - 4;
          const color = getCourseColor(block.sigle);
          const bInfo = getBuildingInfo(block.room);

          const card = createEl('div', {
            class: `ps-event-card ${block.isConflict ? 'is-conflict' : ''} ${isDimmed ? 'dimmed' : ''} ${isHidden ? 'hidden' : ''}`,
            'data-id': block.id,
            'data-sigle': block.sigle,
            style: {
              top: `${top}px`,
              height: `${height}px`,
              background: color.bg,
              color: color.text,
              borderColor: color.border,
              left: totalCols > 1 ? `calc(${block.colIndex * (100 / totalCols)}% + 2px)` : '3px',
              width: totalCols > 1 ? `calc(${100 / totalCols}% - 4px)` : 'calc(100% - 6px)'
            }
          });

          const courseData = STATE.parsedData.courses[block.sigle] || {};
          const titleText = courseData.title || block.sigle;

          let freqTag = '';
          if (block.frequency === 'B1') freqTag = '• Sem. A';
          else if (block.frequency === 'B2') freqTag = '• Sem. B';

          const topWrap = createEl('div', {},
            createEl('div', { class: 'ps-event-top' },
              createEl('span', { class: 'ps-event-sigle' }, block.sigle),
              createEl('span', { class: 'ps-badge-type', style: 'background:rgba(0,0,0,0.2);' },
                block.type === 'Cours' ? 'Théorie' : block.type === 'Laboratoire' ? 'Lab' : 'Théorie / Lab'
              )
            ),
            height > 58 ? createEl('div', { class: 'ps-event-title', title: titleText }, titleText) : null
          );

          const metaItems = [
            createEl('span', { class: 'ps-meta-item' }, `${bInfo.icon} ${block.room}`)
          ];
          if (block.groupe) {
            metaItems.push(createEl('span', { class: 'ps-meta-item' }, `Gr. ${block.groupe}`));
          }
          metaItems.push(
            createEl('span', { class: 'ps-event-time' }, `${block.startTime}–${block.endTime}${freqTag ? ' ' + freqTag : ''}`)
          );

          const metaDiv = createEl('div', { class: 'ps-event-meta' }, ...metaItems);

          card.append(topWrap, metaDiv);
          card.addEventListener('click', () => openCourseModal(block.sigle, block));
          dayContainer.appendChild(card);
        });
      });
    });
  }

  /* ==========================================================================
     6. MODALS & INTERACTION HANDLERS
     ========================================================================== */

  function openCourseModal(sigle, activeSession) {
    const course = STATE.parsedData.courses[sigle];
    if (!course) return;

    const modalContainer = document.getElementById('ps-modal-container');
    if (!modalContainer) return;
    const color = getCourseColor(sigle);
    const teachersList = course.teachers && course.teachers.length > 0 ? course.teachers : ['Non spécifié'];
    const sessions = course.sessions || [];

    const availableColors = [
      '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899',
      '#06B6D4', '#F97316', '#14B8A6', '#C53030', '#6366F1',
      '#84CC16', '#475569', '#E11D48', '#7C3AED', '#0D9488'
    ];

    const closeBtn = createEl('button', {
      type: 'button',
      class: 'ps-modal-close',
      id: 'ps-modal-close',
      style: `color:${color.text};`
    }, '×');

    const modalBackdrop = createEl('div', { class: 'ps-modal-backdrop', id: 'ps-modal-backdrop' },
      createEl('div', { class: 'ps-modal-card' },
        createEl('div', { class: 'ps-modal-header', style: `background:${color.bg}; color:${color.text};` },
          createEl('div', {},
            createEl('h3', { style: 'margin:0; font-size:18px; font-weight:800;' }, course.sigle),
            createEl('div', { style: 'font-size:13px; opacity:0.9; margin-top:2px;' }, course.title || course.sigle)
          ),
          closeBtn
        ),
        createEl('div', { class: 'ps-modal-body' },
          createEl('div', { style: 'display:flex; justify-content:space-between; margin-bottom:16px;' },
            createEl('div', {}, createEl('strong', {}, 'Crédits : '), course.credits ? `${course.credits} cr.` : 'N/A'),
            createEl('div', {},
              createEl('strong', {}, 'Gr. Théorie : '), course.groupeTheo || '—', ' • ',
              createEl('strong', {}, 'Gr. Lab : '), course.groupeLab || '—'
            )
          ),
          createEl('div', { style: 'margin-bottom:16px;' },
            createEl('strong', {}, '👤 Enseignant(s) :'),
            createEl('ul', { style: 'margin:6px 0 0 18px; padding:0;' },
              ...teachersList.map(t => createEl('li', {}, t))
            )
          ),
          createEl('div', { style: 'margin-bottom:16px;' },
            createEl('strong', {}, '🗓️ Séances de la semaine :'),
            createEl('div', { style: 'margin-top:8px; display:flex; flex-direction:column; gap:6px;' },
              ...sessions.map(s => {
                const b = getBuildingInfo(s.room);
                return createEl('div', {
                  style: 'padding:8px 12px; background:var(--poly-surface-2); border-radius:8px; display:flex; justify-content:space-between; align-items:center;'
                },
                  createEl('div', {},
                    createEl('strong', {}, s.day), ` : ${s.startTime} – ${s.endTime} (${s.type})`,
                    createEl('div', { style: 'font-size:11px; color:var(--poly-text-muted);' }, `${b.building} • ${b.floor}`)
                  ),
                  createEl('span', { style: 'font-weight:700; font-size:12px;' }, `${b.icon} ${s.room}`)
                );
              })
            )
          ),
          createEl('div', { style: 'margin-top:20px; border-top:1px solid var(--poly-border); padding-top:16px;' },
            createEl('strong', {}, '🎨 Personnaliser la couleur du cours :'),
            createEl('div', { class: 'ps-color-picker-row' },
              ...availableColors.map(c =>
                createEl('span', {
                  class: `ps-color-option ${color.bg === c ? 'selected' : ''}`,
                  style: `background:${c};`,
                  'data-color': c
                })
              )
            )
          )
        )
      )
    );

    modalContainer.replaceChildren(modalBackdrop);

    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeModal();
    });

    modalBackdrop.addEventListener('click', (e) => {
      if (e.target.id === 'ps-modal-backdrop') {
        e.preventDefault();
        e.stopPropagation();
        closeModal();
      }
    });

    modalContainer.querySelectorAll('.ps-color-option').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const chosenColor = el.getAttribute('data-color');
        STATE.customColors[sigle] = chosenColor;
        saveState();
        closeModal();
        renderUI();
      });
    });
  }

  function closeModal() {
    const modalContainer = document.getElementById('ps-modal-container');
    if (modalContainer) modalContainer.replaceChildren();
  }

  function bindUIEvents() {
    // Week Filter Tabs
    document.querySelectorAll('[data-action="filter-week"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        STATE.weekFilter = btn.getAttribute('data-week');
        saveState();
        renderUI();
      });
    });

    // View Switcher (Modern vs Classic)
    const viewToggle = document.getElementById('ps-view-toggle');
    if (viewToggle) {
      viewToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        STATE.view = STATE.view === 'modern' ? 'classic' : 'modern';
        saveState();
        toggleViewVisibility();
        renderUI();
      });
    }

    // Color swatch click on cards
    document.querySelectorAll('[data-action="pick-color"]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const sigle = el.getAttribute('data-sigle');
        openCourseModal(sigle);
      });
    });

    // Course card click
    document.querySelectorAll('.ps-course-card').forEach(card => {
      card.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const sigle = card.getAttribute('data-sigle');
        openCourseModal(sigle);
      });
    });

    // Export .ics
    const exportIcsBtn = document.getElementById('ps-export-ics');
    if (exportIcsBtn) {
      exportIcsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        exportICalendar(e);
      });
    }
  }

  function toggleViewVisibility() {
    const isModern = STATE.view === 'modern';
    document.body.classList.toggle('ps-modern-active', isModern);
    document.documentElement.classList.toggle('ps-modern-active', isModern);

    const root = document.getElementById('polyschedule-root');
    if (root) {
      if (isModern) root.classList.remove('poly-orig-hidden');
      else root.classList.add('poly-orig-hidden');
    }

    // Floating button in classic view to easily re-enable modern view
    let floatingBtn = document.getElementById('ps-classic-reopen-btn');
    if (!floatingBtn) {
      floatingBtn = document.createElement('div');
      floatingBtn.id = 'ps-classic-reopen-btn';
      floatingBtn.className = 'ps-classic-floating-btn';
      floatingBtn.innerHTML = `
        <button type="button" title="Activer la vue moderne PolySchedule">
          ✨ Activer PolySchedule
        </button>
      `;
      document.body.appendChild(floatingBtn);
      floatingBtn.querySelector('button').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        STATE.view = 'modern';
        saveState();
        toggleViewVisibility();
        renderUI();
      });
    }
    floatingBtn.style.display = isModern ? 'none' : 'block';

    const origSelectors = [
      '.wrapperPourListeCoursResume',
      '.wrapperPourListeCoursActuels',
      '.tableListeCoursActuels',
      '.colSoustitreGauche',
      '.colSoustitreDroite',
      '.noteEncadree',
      '#bordureEntete',
      '#filetEntete',
      '#filetPiedDePage'
    ];

    document.querySelectorAll(origSelectors.join(',')).forEach(el => {
      const row = el.closest('.row') || el;
      if (isModern) row.classList.add('poly-orig-hidden');
      else row.classList.remove('poly-orig-hidden');
    });

    // Hide original page title "Horaire Personnel" in modern view
    document.querySelectorAll('h2.titre').forEach(h2 => {
      if (isModern) h2.classList.add('poly-orig-hidden');
      else h2.classList.remove('poly-orig-hidden');
    });

    // Hide original h3 headers "Liste des cours et des groupes" and "Horaire Détaillé"
    document.querySelectorAll('h3').forEach(h3 => {
      const txt = h3.textContent.trim().toLowerCase();
      if (txt.includes('liste des cours') || txt.includes('horaire d')) {
        const row = h3.closest('.row') || h3;
        if (isModern) row.classList.add('poly-orig-hidden');
        else row.classList.remove('poly-orig-hidden');
      }
    });

    // Hide <hr> and <br> elements inside form in modern view
    const form = document.querySelector('form');
    if (form) {
      form.querySelectorAll('hr, br').forEach(el => {
        if (isModern) el.classList.add('poly-orig-hidden');
        else el.classList.remove('poly-orig-hidden');
      });
    }
  }

  /* ==========================================================================
     7. ICALENDAR (.ICS) EXPORT GENERATOR
     ========================================================================== */

  function exportICalendar(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const data = STATE.parsedData;
    if (!data || !data.blocks) return;

    const yearMatch = data.term ? data.term.match(/\b(20\d{2})\b/) : null;
    const year = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();

    // Default semester dates (Automne: Monday August 24th -> December 10th)
    let semStart = new Date(year, 7, 24);
    let semEnd = new Date(year, 11, 10, 23, 59, 59);

    const termLower = data.term.toLowerCase();
    if (termLower.includes('hiver')) {
      semStart = new Date(year, 0, 6);
      semEnd = new Date(year, 3, 30, 23, 59, 59);
    } else if (termLower.includes('été') || termLower.includes('ete')) {
      semStart = new Date(year, 4, 4);
      semEnd = new Date(year, 7, 15, 23, 59, 59);
    }

    const dayMapToNum = { 'Lundi': 1, 'Mardi': 2, 'Mercredi': 3, 'Jeudi': 4, 'Vendredi': 5, 'Samedi': 6, 'Dimanche': 0 };

    function formatDate(d) {
      return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    }

    function formatLocalDate(d, timeStr) {
      const [h, m] = timeStr.split(':').map(Number);
      const res = new Date(d);
      res.setHours(h, m, 0, 0);
      const year = res.getFullYear();
      const month = String(res.getMonth() + 1).padStart(2, '0');
      const day = String(res.getDate()).padStart(2, '0');
      const hours = String(res.getHours()).padStart(2, '0');
      const mins = String(res.getMinutes()).padStart(2, '0');
      return `${year}${month}${day}T${hours}${mins}00`;
    }

    let icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Polytechnique Montreal//PolySchedule//FR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Horaire ' + data.term,
      'X-WR-TIMEZONE:America/Toronto'
    ];

    data.blocks.forEach(block => {
      const course = data.courses[block.sigle] || {};
      const targetDay = dayMapToNum[block.day];
      const color = getCourseColor(block.sigle);

      const firstDate = new Date(semStart);
      while (firstDate.getDay() !== targetDay) {
        firstDate.setDate(firstDate.getDate() + 1);
      }

      if (block.frequency === 'B2') {
        firstDate.setDate(firstDate.getDate() + 7);
      }

      const dtStart = formatLocalDate(firstDate, block.startTime);
      const dtEnd = formatLocalDate(firstDate, block.endTime);
      const bInfo = getBuildingInfo(block.room);

      const freqRule = block.frequency === 'B1' || block.frequency === 'B2'
        ? `RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=${formatDate(semEnd)}`
        : `RRULE:FREQ=WEEKLY;UNTIL=${formatDate(semEnd)}`;

      const teachersStr = course.teachers ? course.teachers.join(', ') : '';

      icsContent.push(
        'BEGIN:VEVENT',
        `UID:${block.id}@polyschedule.polymtl.ca`,
        `DTSTAMP:${formatDate(new Date())}`,
        `DTSTART;TZID=America/Toronto:${dtStart}`,
        `DTEND;TZID=America/Toronto:${dtEnd}`,
        freqRule,
        `SUMMARY:[${block.sigle}] ${course.title || block.sigle} (${block.type})`,
        `LOCATION:${block.room} (${bInfo.building})`,
        `COLOR:${color.bg}`,
        `X-APPLE-CALENDAR-COLOR:${color.bg}`,
        `X-COLOR:${color.bg}`,
        `CATEGORIES:${block.sigle}`,
        `DESCRIPTION:Cours : ${course.title || block.sigle}\\nGroupe : ${block.groupe || 'N/A'}\\nEnseignant(s) : ${teachersStr}\\nFréquence : ${block.frequency}\\nLocal : ${block.room} (${bInfo.building})`,
        'END:VEVENT'
      );
    });

    icsContent.push('END:VCALENDAR');

    const blob = new Blob([icsContent.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Horaire_${data.term.replace(/[^a-zA-Z0-9]/g, '_')}.ics`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(url);
    }, 300);
  }

  /* ==========================================================================
     8. LISTENERS & INITIALIZATION
     ========================================================================== */

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message.action === 'polyScheduleStateChanged' && message.state) {
        Object.assign(STATE, message.state);
        renderUI();
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.polyScheduleState && changes.polyScheduleState.newValue) {
        Object.assign(STATE, changes.polyScheduleState.newValue);
        renderUI();
      }
    });
  }

  async function init() {
    await loadState();

    const hasScheduleData = document.querySelector('.wrapperPourListeCoursActuels') ||
                            document.querySelector('.wrapperPourListeCoursResume') ||
                            (document.body && document.body.textContent && document.body.textContent.includes('Horaire'));

    if (!hasScheduleData) {
      console.log('[PolySchedule] Schedule table not detected on current page.');
      return;
    }

    STATE.parsedData = parsePage();
    console.log('[PolySchedule] Parsed data successfully:', STATE.parsedData);

    renderUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
