/**
 * PolySchedule | Toolbar Popup Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  const toggleModern = document.getElementById('toggle-modern-view');
  const weekIndicator = document.getElementById('week-indicator');

  // Compute current semester week
  function updateWeekInfo() {
    const now = new Date();
    const month = now.getMonth();
    let semStart;
    if (month >= 7 && month <= 11) {
      semStart = new Date(now.getFullYear(), 7, 28);
    } else if (month >= 0 && month <= 4) {
      semStart = new Date(now.getFullYear(), 0, 8);
    } else {
      semStart = new Date(now.getFullYear(), 4, 4);
    }

    const diffDays = Math.floor((now - semStart) / (1000 * 60 * 60 * 24));
    const weekNum = Math.max(1, Math.floor(diffDays / 7) + 1);
    const isWeekA = weekNum % 2 !== 0;
    const weekLetter = isWeekA ? 'A (B1)' : 'B (B2)';

    if (weekIndicator) {
      const prefix = document.createTextNode('Semaine académique ');
      const strong1 = document.createElement('strong');
      strong1.textContent = `#${weekNum}`;
      const mid = document.createTextNode(' • Laboratoires ');
      const strong2 = document.createElement('strong');
      strong2.textContent = `Semaine ${weekLetter}`;
      weekIndicator.replaceChildren(prefix, strong1, mid, strong2);
    }
  }
  updateWeekInfo();

  // Load state
  let state = {
    view: 'modern',
    weekFilter: 'all',
    customColors: {}
  };

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const res = await new Promise(r => chrome.storage.local.get(['polyScheduleState'], r));
      if (res && res.polyScheduleState) {
        state = { ...state, ...res.polyScheduleState };
      }
    } else {
      const local = localStorage.getItem('polyScheduleState');
      if (local) state = { ...state, ...JSON.parse(local) };
    }
  } catch (e) {
    console.warn('[Popup] Error reading state:', e);
  }

  // Populate UI
  if (toggleModern) {
    toggleModern.checked = state.view === 'modern';
  }

  // Save and notify tabs
  async function persistChanges() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await chrome.storage.local.set({ polyScheduleState: state });

        if (chrome.tabs && chrome.tabs.query) {
          chrome.tabs.query({}, tabs => {
            tabs.forEach(t => {
              if (t.url && (t.url.includes('dossieretudiant.polymtl.ca') || t.url.includes('PresentationHorairePersServlet') || t.url.includes('polyScheduleExtension'))) {
                chrome.tabs.sendMessage(t.id, { action: 'polyScheduleStateChanged', state }).catch(() => {});
              }
            });
          });
        }
      }
      localStorage.setItem('polyScheduleState', JSON.stringify(state));
    } catch (e) {
      console.warn('[Popup] Error saving state:', e);
    }
  }

  if (toggleModern) {
    toggleModern.addEventListener('change', () => {
      state.view = toggleModern.checked ? 'modern' : 'classic';
      persistChanges();
    });
  }
});
