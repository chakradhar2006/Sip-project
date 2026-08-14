/* =====================================================
   LEDGER — LOAN APPROVAL INTELLIGENCE
   Complete Interactive JavaScript (Robust & Defensive)
   ===================================================== */

(function () {
  'use strict';

  // ══════════════════════════════════════════
  // 1. HEADER SCROLL SHADOW & SMOOTH SCROLL
  // ══════════════════════════════════════════
  const header = document.querySelector('header.top');
  if (header) {
    window.addEventListener('scroll', () => {
      header.classList.toggle('scrolled', window.scrollY > 16);
    }, { passive: true });
  }

  // ══════════════════════════════════════════
  // 2. HERO STAT COUNTERS (animate on load)
  // ══════════════════════════════════════════
  function animateCounter(el) {
    const target = parseFloat(el.dataset.target);
    if (isNaN(target)) return;
    const suffix = el.dataset.suffix || '';
    const duration = 1200;
    const start = performance.now();
    const isDecimal = target % 1 !== 0;

    function update(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = eased * target;
      el.textContent = (isDecimal ? value.toFixed(1) : Math.round(value)) + suffix;
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  const heroStats = document.querySelectorAll('.stat-num[data-target]');
  if ('IntersectionObserver' in window && heroStats.length > 0) {
    const heroObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          heroObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.3 });
    heroStats.forEach(s => heroObserver.observe(s));
  } else {
    heroStats.forEach(animateCounter);
  }

  // ══════════════════════════════════════════
  // 3. SCROLL REVEAL
  // ══════════════════════════════════════════
  const revealEls = document.querySelectorAll('.about-card, .agent-card, .result-card');
  if ('IntersectionObserver' in window && revealEls.length > 0) {
    revealEls.forEach(el => el.classList.add('reveal'));
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry, i) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add('visible'), i * 70);
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    revealEls.forEach(el => revealObserver.observe(el));
  }

  // ══════════════════════════════════════════
  // 4. TOGGLE GROUPS (Credit, Employed, Married)
  // ══════════════════════════════════════════
  const groups = { credit: '1', employed: 'No', married: 'Yes' };
  document.querySelectorAll('.toggle-row').forEach(row => {
    const key = row.dataset.group;
    const activeBtn = row.querySelector('.active');
    if (activeBtn) {
      groups[key] = activeBtn.dataset.value;
    }

    row.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        row.querySelectorAll('button').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        groups[key] = btn.dataset.value;
        liveUpdate();
      });
    });
  });

  // ══════════════════════════════════════════
  // 5. LOAN TERM SLIDER
  // ══════════════════════════════════════════
  const termRange = document.getElementById('termRange');
  const termValue = document.getElementById('termValue');
  const termYears = document.getElementById('termYears');

  function syncTermDisplay() {
    if (!termRange) return;
    const months = Number(termRange.value) || 360;
    if (termValue) termValue.textContent = months;
    const years = months / 12;
    if (termYears) {
      termYears.textContent = Number.isInteger(years) ? years : years.toFixed(1);
    }
    termRange.setAttribute('aria-valuetext', `${months} months (${(months / 12).toFixed(1)} years)`);

    const pct = ((months - 6) / (480 - 6)) * 100;
    termRange.style.background =
      `linear-gradient(to right, rgba(30,24,16,0.6) 0%, rgba(30,24,16,0.6) ${pct}%, rgba(30,24,16,0.18) ${pct}%, rgba(30,24,16,0.18) 100%)`;
  }

  if (termRange) {
    termRange.addEventListener('input', () => { syncTermDisplay(); liveUpdate(); });
    syncTermDisplay();
  }

  // ══════════════════════════════════════════
  // 6. LIVE PREVIEW & INPUT LISTENERS
  // ══════════════════════════════════════════
  ['income', 'coincome', 'loanamt', 'dependents', 'education'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', liveUpdate);
      el.addEventListener('change', liveUpdate);
    }
  });

  function liveUpdate() {
    const a = readApplicant();
    const r = scoreApplicant(a);
    const pct = Math.round(r.prob * 100);

    const liveBar = document.getElementById('liveBar');
    const liveProb = document.getElementById('liveProb');

    if (liveBar) {
      liveBar.style.width = pct + '%';
      liveBar.style.backgroundPosition = (100 - pct) + '% 50%';
    }
    if (liveProb) {
      liveProb.textContent = pct + '%';
      if (r.approved) {
        liveProb.style.color = 'var(--approve)';
      } else {
        liveProb.style.color = pct > 35 ? 'var(--brass-deep)' : 'var(--reject)';
      }
    }
  }

  // ══════════════════════════════════════════
  // 7. SCORING MODEL LOGIC
  // ══════════════════════════════════════════
  const EDUCATION_WEIGHT = {
    'High School': 0,
    'Diploma': 0.5,
    'Graduate': 1.0,
    'Post Graduate': 1.5,
  };

  const WEIGHTS = {
    intercept: 0.1,
    credit: 1.6,
    income: 1.15,
    loan: 1.05,
    term: 0.45,
    edu: 0.65,
    employed: 0.85,
    dependents: 0.18,
  };

  function clip(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function standardize(x, mean, std) { return (x - mean) / std; }

  function readApplicant() {
    const incomeEl = document.getElementById('income');
    const coincomeEl = document.getElementById('coincome');
    const loanamtEl = document.getElementById('loanamt');
    const dependentsEl = document.getElementById('dependents');
    const educationEl = document.getElementById('education');

    return {
      income: incomeEl ? (Number(incomeEl.value) || 0) : 55000,
      coincome: coincomeEl ? (Number(coincomeEl.value) || 0) : 10000,
      loanamt: loanamtEl ? (Number(loanamtEl.value) || 0) : 200,
      term: termRange ? (Number(termRange.value) || 360) : 360,
      dependents: dependentsEl ? Number(dependentsEl.value) : 1,
      credit: groups.credit !== undefined ? Number(groups.credit) : 1,
      education: educationEl ? educationEl.value : 'Graduate',
      employed: groups.employed || 'No',
      married: groups.married || 'Yes',
    };
  }

  function scoreApplicant(a) {
    const totalIncome = a.income + a.coincome;

    const incomeZ = clip(standardize(totalIncome, 55000, 26000), -2.4, 2.4);
    const loanZ   = clip(standardize(a.loanamt, 300, 160), -2.4, 2.4);
    const termZ   = clip(standardize(a.term, 240, 140), -2.4, 2.4);
    const eduNorm = (EDUCATION_WEIGHT[a.education] ?? 1.0) / 1.5;

    const creditTerm    = WEIGHTS.credit * (a.credit === 1 ? 1.0 : -1.2);
    const incomeTerm    = WEIGHTS.income * incomeZ;
    const loanTerm      = WEIGHTS.loan * -loanZ;
    const termTerm      = WEIGHTS.term * -termZ;
    const eduTerm       = WEIGHTS.edu * eduNorm;
    const employedTerm  = WEIGHTS.employed * (a.employed === 'Yes' ? -0.9 : 0.2);
    const dependsTerm   = WEIGHTS.dependents * -a.dependents;

    const raw = WEIGHTS.intercept + creditTerm + incomeTerm + loanTerm
              + termTerm + eduTerm + employedTerm + dependsTerm;
    const prob = 1 / (1 + Math.exp(-raw));
    const approved = prob >= 0.5;

    const maxAbsWeight = Math.max(
      Math.abs(creditTerm), Math.abs(incomeTerm), Math.abs(loanTerm),
      Math.abs(termTerm), Math.abs(eduTerm), Math.abs(employedTerm),
      Math.abs(dependsTerm), 0.01
    );

    const contributions = [
      { label: a.credit === 1 ? 'Good credit history' : 'Poor credit history', weight: creditTerm, positive: creditTerm >= 0, pct: Math.abs(creditTerm) / maxAbsWeight },
      { label: `Combined income (₹${totalIncome.toLocaleString('en-IN')}/yr)`, weight: incomeTerm, positive: incomeTerm >= 0, pct: Math.abs(incomeTerm) / maxAbsWeight },
      { label: `Loan requested (₹${a.loanamt}k)`, weight: loanTerm, positive: loanTerm >= 0, pct: Math.abs(loanTerm) / maxAbsWeight },
      { label: `Loan term (${a.term} months)`, weight: termTerm, positive: termTerm >= 0, pct: Math.abs(termTerm) / maxAbsWeight },
      { label: `${a.education} education`, weight: eduTerm, positive: eduTerm >= 0, pct: Math.abs(eduTerm) / maxAbsWeight },
      { label: a.employed === 'Yes' ? 'Self-employed (higher risk)' : 'Salaried employment', weight: employedTerm, positive: employedTerm >= 0, pct: Math.abs(employedTerm) / maxAbsWeight },
      { label: `${a.dependents} dependent(s)`, weight: dependsTerm, positive: dependsTerm >= 0, pct: Math.abs(dependsTerm) / maxAbsWeight },
    ];

    return { raw, score: raw, prob, approved, contributions, totalIncome };
  }

  // ══════════════════════════════════════════
  // 8. RENDER RESULT (Immediate & Animated)
  // ══════════════════════════════════════════
  let lastResult = null;

  function renderResult(a, r) {
    const stampZone       = document.getElementById('stampZone');
    const resultStatus    = document.getElementById('resultStatus');
    const probValue       = document.getElementById('probValue');
    const meterFill       = document.getElementById('meterFill');
    const meter           = document.querySelector('.meter');
    const confidenceBlock = document.getElementById('confidenceBlock');
    const factorsBlock    = document.getElementById('factorsBlock');
    const resultFooter    = document.getElementById('resultFooter');
    const resultCard      = document.getElementById('resultCard');

    if (resultStatus) {
      resultStatus.innerHTML = `<span class="status-dot active" style="background:${r.approved ? 'var(--approve-light)' : 'var(--reject-light)'}; box-shadow: 0 0 0 3px ${r.approved ? 'rgba(78,158,110,0.2)' : 'rgba(196,74,74,0.2)'};"></span> Assessment complete`;
    }

    if (stampZone) {
      stampZone.innerHTML = '';
      const stamp = document.createElement('div');
      stamp.className = 'stamp ' + (r.approved ? 'approve' : 'reject');
      stamp.textContent = r.approved ? 'Approved' : 'Rejected';
      stampZone.appendChild(stamp);
    }

    const pct = Math.round(r.prob * 100);

    if (confidenceBlock) {
      confidenceBlock.style.display = 'block';
    }
    if (probValue) {
      probValue.textContent = pct + '%';
      probValue.style.color = r.approved ? 'var(--approve-light)' : 'var(--reject-light)';
    }

    if (meterFill) {
      requestAnimationFrame(() => {
        meterFill.style.width = pct + '%';
        if (meter) {
          meter.setAttribute('aria-valuenow', pct);
          meter.setAttribute('aria-valuetext', `${pct}% approval probability`);
        }
      });
    }

    if (factorsBlock) {
      factorsBlock.style.display = 'block';
    }
    const list = document.getElementById('factorsList');
    if (list) {
      list.innerHTML = '';
      const sorted = [...r.contributions].sort((x, y) => Math.abs(y.weight) - Math.abs(x.weight));
      sorted.forEach((c, i) => {
        const row = document.createElement('div');
        row.className = 'factor-item';
        row.setAttribute('role', 'listitem');
        row.style.animationDelay = (i * 45) + 'ms';

        const sign = c.weight > 0 ? '+' : '';
        const barWidth = Math.round(c.pct * 100);
        row.innerHTML = `
          <span style="font-size:13px; min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${c.label}">${c.label}</span>
          <div class="factor-bar-wrap">
            <div class="factor-bar ${c.positive ? 'pos' : 'neg'}" style="width:${barWidth}%"></div>
          </div>
          <span class="factor-tag ${c.positive ? 'pos' : 'neg'}">${sign}${c.weight.toFixed(2)}</span>
        `;
        list.appendChild(row);
      });
    }

    if (resultFooter) {
      resultFooter.style.display = 'flex';
    }

    if (window.innerWidth < 900 && resultCard) {
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ══════════════════════════════════════════
  // 9. FORM SUBMISSION
  // ══════════════════════════════════════════
  const loanForm = document.getElementById('loanForm');
  const submitBtn = document.getElementById('submitBtn');

  if (loanForm) {
    loanForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const a = readApplicant();
      const r = scoreApplicant(a);
      lastResult = { applicant: a, result: r };

      // Button feedback if elements exist
      const btnText = submitBtn?.querySelector?.('.btn-text');
      const btnArrow = submitBtn?.querySelector?.('.btn-arrow');
      if (submitBtn) submitBtn.disabled = true;
      if (btnText) btnText.textContent = 'Processing…';
      if (btnArrow) btnArrow.style.opacity = '0';

      setTimeout(() => {
        renderResult(a, r);
        if (submitBtn) submitBtn.disabled = false;
        if (btnText) btnText.textContent = 'Run assessment';
        if (btnArrow) btnArrow.style.opacity = '1';

        showToast(r.approved
          ? `✓ Approved at ${Math.round(r.prob * 100)}% confidence`
          : `✗ Rejected — ${Math.round(r.prob * 100)}% approval probability`
        );
      }, 250);
    });
  }

  // ══════════════════════════════════════════
  // 10. RESET BUTTON
  // ══════════════════════════════════════════
  const resetBtn = document.getElementById('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      const incomeEl = document.getElementById('income');
      const coincomeEl = document.getElementById('coincome');
      const loanamtEl = document.getElementById('loanamt');
      const dependentsEl = document.getElementById('dependents');
      const educationEl = document.getElementById('education');

      if (incomeEl) incomeEl.value = 55000;
      if (coincomeEl) coincomeEl.value = 10000;
      if (loanamtEl) loanamtEl.value = 200;
      if (dependentsEl) dependentsEl.value = 1;
      if (educationEl) educationEl.value = 'Graduate';
      if (termRange) {
        termRange.value = 360;
        syncTermDisplay();
      }

      document.querySelectorAll('.toggle-row').forEach(row => {
        const key = row.dataset.group;
        row.querySelectorAll('button').forEach(btn => {
          btn.classList.remove('active');
          btn.setAttribute('aria-pressed', 'false');
        });
        const defaultVals = { credit: '1', employed: 'No', married: 'Yes' };
        const defaultBtn = row.querySelector(`[data-value="${defaultVals[key]}"]`);
        if (defaultBtn) {
          defaultBtn.classList.add('active');
          defaultBtn.setAttribute('aria-pressed', 'true');
          groups[key] = defaultVals[key];
        }
      });

      const stampZone = document.getElementById('stampZone');
      if (stampZone) {
        stampZone.innerHTML = `
          <div class="stamp-placeholder">
            <div class="placeholder-icon">&#128203;</div>
            <p>Submit the application record to see the model's decision and confidence stamped here.</p>
          </div>`;
      }
      const confidenceBlock = document.getElementById('confidenceBlock');
      if (confidenceBlock) confidenceBlock.style.display = 'none';
      const factorsBlock = document.getElementById('factorsBlock');
      if (factorsBlock) factorsBlock.style.display = 'none';
      const resultFooter = document.getElementById('resultFooter');
      if (resultFooter) resultFooter.style.display = 'none';
      const resultStatus = document.getElementById('resultStatus');
      if (resultStatus) {
        resultStatus.innerHTML = '<span class="status-dot idle"></span> Awaiting submission';
      }

      lastResult = null;
      liveUpdate();
      showToast('Form reset to defaults');
    });
  }

  // ══════════════════════════════════════════
  // 11. EXPORT / COPY RESULT
  // ══════════════════════════════════════════
  const exportBtn = document.getElementById('exportBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      if (!lastResult) {
        showToast('Run an assessment first');
        return;
      }
      const { applicant: a, result: r } = lastResult;
      const lines = [
        '=== LEDGER CREDIT RISK ASSESSMENT ===',
        `Date: ${new Date().toLocaleString('en-IN')}`,
        `Decision: ${r.approved ? 'APPROVED' : 'REJECTED'}`,
        `Approval Probability: ${Math.round(r.prob * 100)}%`,
        '',
        '--- Applicant Profile ---',
        `Applicant Income: ₹${a.income.toLocaleString('en-IN')}/yr`,
        `Co-applicant Income: ₹${a.coincome.toLocaleString('en-IN')}/yr`,
        `Combined Income: ₹${(a.income + a.coincome).toLocaleString('en-IN')}/yr`,
        `Loan Amount: ₹${a.loanamt}k`,
        `Loan Term: ${a.term} months (${(a.term / 12).toFixed(1)} years)`,
        `Education: ${a.education}`,
        `Credit History: ${a.credit === 1 ? 'Good' : 'Poor'}`,
        `Self-employed: ${a.employed}`,
        `Married: ${a.married}`,
        `Dependents: ${a.dependents}`,
        '',
        '--- Contributing Factors (Ranked) ---',
        ...[...r.contributions]
          .sort((x, y) => Math.abs(y.weight) - Math.abs(x.weight))
          .map(c => `  ${c.positive ? '+' : ''}${c.weight.toFixed(3)}  ${c.label}`),
      ];

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lines.join('\n'))
          .then(() => showToast('✓ Assessment copied to clipboard'))
          .catch(() => showToast('Could not copy automatically'));
      } else {
        showToast('✓ Assessment ready');
      }
    });
  }

  // ══════════════════════════════════════════
  // 12. TOAST NOTIFICATIONS
  // ══════════════════════════════════════════
  let toastTimer = null;
  function showToast(message, duration = 3000) {
    let toast = document.getElementById('toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toast';
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
  }

  // ══════════════════════════════════════════
  // 13. AGENT CHAT SYSTEM
  // ══════════════════════════════════════════
  const chatWindow = document.getElementById('chatWindow');

  function addMsg(text, who) {
    if (!chatWindow) return null;
    const div = document.createElement('div');
    div.className = 'msg ' + who;
    div.setAttribute('role', 'article');
    if (who === 'agent') {
      const icon = document.createElement('span');
      icon.className = 'msg-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '🤖';
      const content = document.createElement('span');
      content.innerHTML = text;
      div.appendChild(icon);
      div.appendChild(content);
    } else {
      div.textContent = text;
    }
    chatWindow.appendChild(div);
    chatWindow.scrollTop = chatWindow.scrollHeight;
    return div;
  }

  function addTypingIndicator() {
    if (!chatWindow) return null;
    const div = document.createElement('div');
    div.className = 'msg agent';
    div.id = 'typingIndicator';
    div.setAttribute('aria-label', 'Agent is typing');
    div.innerHTML = `<span class="msg-icon" aria-hidden="true">🤖</span>
      <div class="typing-dots"><span></span><span></span><span></span></div>`;
    chatWindow.appendChild(div);
    chatWindow.scrollTop = chatWindow.scrollHeight;
    return div;
  }

  const FEATURE_RANKING = [
    ['Credit history', WEIGHTS.credit],
    ['Combined applicant income', WEIGHTS.income],
    ['Loan amount requested', WEIGHTS.loan],
    ['Self-employment status', WEIGHTS.employed],
    ['Education level', WEIGHTS.edu],
    ['Loan term length', WEIGHTS.term],
    ['Number of dependents', WEIGHTS.dependents],
  ].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

  const DEFINITIONS = {
    'credit history': "Credit history reflects whether the applicant has reliably repaid past debts. It's toggled Good/Poor here, and it is the <b>single strongest factor</b> in the credit risk model.",
    'co-applicant': "A co-applicant (e.g. a spouse or partner) applies jointly. Their income is combined with the main applicant's income to calculate affordability.",
    'coapplicant': "A co-applicant applies jointly; their income increases the combined income pool evaluated by the model.",
    'self-employed': "Self-employment is evaluated with a slightly higher risk factor due to possible income variability compared to regular salaried employment.",
    'self employed': "Self-employment is evaluated with a slightly higher risk factor due to possible income variability compared to regular salaried employment.",
    'dependents': "Dependents represent household members financially reliant on the applicant. More dependents slightly lower approval probability to account for living expenses.",
    'loan term': "The loan term is the duration in months. Shorter terms reduce interest exposure and are scored slightly favorably.",
    'education': "Education level reflects earning stability and career trajectory (Post Graduate > Graduate > Diploma > High School).",
    'income': "The model considers <b>combined income</b> (applicant + co-applicant) relative to the requested loan amount.",
  };

  function parseWhatIf(query, baseApplicant) {
    const a = { ...baseApplicant };
    let matched = false;
    const numMatch = query.match(/[\d,]+/);
    const num = numMatch ? Number(numMatch[0].replace(/,/g, '')) : null;

    if (/income/.test(query) && !/co[\s-]?appl/.test(query) && num !== null) { a.income = num; matched = true; }
    if (/co[\s-]?appl/.test(query) && num !== null) { a.coincome = num; matched = true; }
    if (/loan amount|loanamt/.test(query) && num !== null) { a.loanamt = num; matched = true; }
    if (/\bterm\b/.test(query) && num !== null) { a.term = num; matched = true; }
    if (/dependents?/.test(query) && num !== null) { a.dependents = num; matched = true; }
    if (/credit/.test(query)) {
      if (/good/.test(query)) { a.credit = 1; matched = true; }
      else if (/poor|bad/.test(query)) { a.credit = 0; matched = true; }
    }
    if (/self.?employed/.test(query)) {
      if (/not|no /.test(query)) { a.employed = 'No'; matched = true; }
      else { a.employed = 'Yes'; matched = true; }
    }
    if (/graduate/.test(query)) {
      if (/post/.test(query))    { a.education = 'Post Graduate'; matched = true; }
      else if (/not/.test(query)){ a.education = 'High School';   matched = true; }
      else                        { a.education = 'Graduate';      matched = true; }
    }
    if (/diploma/.test(query)) { a.education = 'Diploma'; matched = true; }
    if (/married/.test(query)) {
      if (/not|un|single/.test(query)) { a.married = 'No'; matched = true; }
      else { a.married = 'Yes'; matched = true; }
    }
    return matched ? a : null;
  }

  function agentAnswer(q) {
    const query = q.toLowerCase().trim();

    // Greeting
    if (/^(hi|hey|hello|good\s*(morning|afternoon|evening))\b/.test(query)) {
      return "Hello! I can explain the model's decision logic, analyze the current application, or run <i>\"what if\"</i> simulations. Ask away!";
    }
    if (/thank/.test(query)) {
      return "You're welcome! Feel free to test different applicant values or ask for recommendations.";
    }

    // What-if simulation
    if (/what if|if (my|i|the)|suppose|assuming|hypothetically/.test(query)) {
      const baseApp = lastResult ? lastResult.applicant : readApplicant();
      const modified = parseWhatIf(query, baseApp);
      if (!modified) {
        return "Please specify what you'd like to test — e.g. <b>\"what if my income was 85000\"</b> or <b>\"what if credit history was poor\"</b>.";
      }
      const before = lastResult ? lastResult.result : scoreApplicant(baseApp);
      const after = scoreApplicant(modified);
      const bVerdict = before.approved ? 'Approved' : 'Rejected';
      const aVerdict = after.approved  ? 'Approved' : 'Rejected';
      const shift = after.prob > before.prob ? '📈 increased' : after.prob < before.prob ? '📉 decreased' : 'remained unchanged';
      const flip = bVerdict !== aVerdict
        ? ` This would <b>flip the decision</b> from ${bVerdict} → <b>${aVerdict}</b>.`
        : ` The overall verdict remains <b>${aVerdict}</b>.`;
      const bPct = Math.round(before.prob * 100);
      const aPct = Math.round(after.prob * 100);
      const diff = aPct - bPct;
      const diffStr = diff >= 0 ? `+${diff}%` : `${diff}%`;
      return `Simulating that scenario: approval probability ${shift} from <b>${bPct}%</b> to <b>${aPct}%</b> (${diffStr}).${flip}`;
    }

    // Definitions
    if (/what is|what does .* mean|define|meaning of|explain/.test(query)) {
      for (const term in DEFINITIONS) {
        if (query.includes(term)) return DEFINITIONS[term];
      }
      return "I can explain: <b>credit history</b>, <b>income</b>, <b>co-applicant</b>, <b>loan term</b>, <b>dependents</b>, <b>education</b>, or <b>self-employment</b>.";
    }

    // Model accuracy & algorithms
    if (/accuracy|how good|how accurate|how many models|cross.?valid|which model|methodology|algorithm|scikit|random forest|logistic|gradient/.test(query)) {
      return "The ML pipeline evaluates <b>Logistic Regression</b>, <b>Random Forest</b>, and <b>Gradient Boosting</b> using 5-fold cross-validation, selecting the highest-performing classifier (~89.2% test accuracy). This interactive interface evaluates those exact feature importances directly in your browser.";
    }

    // Compare factors
    if (/\bvs\b|compare|difference between|stronger|more important/.test(query)) {
      const hit = FEATURE_RANKING.filter(([name]) =>
        name.toLowerCase().split(' ').some(word => query.includes(word) && word.length > 3)
      );
      if (hit.length >= 2) {
        const stronger = Math.abs(hit[0][1]) >= Math.abs(hit[1][1]) ? hit[0] : hit[1];
        return `Comparing those: <b>${stronger[0]}</b> has a higher weight in determining the outcome.`;
      }
      const ranked = FEATURE_RANKING.map((f, i) => `${i + 1}. ${f[0]}`).join('<br>');
      return `Feature importance ranking:<br><b>${ranked}</b>`;
    }

    // Improvement advice
    if (/improve|increase|better chance|how can i|what should i|what can i|boost/.test(query)) {
      const current = lastResult ? lastResult.result : scoreApplicant(readApplicant());
      if (!current.approved) {
        const worst = [...current.contributions]
          .filter(c => !c.positive)
          .sort((a, b) => a.weight - b.weight)[0];
        if (worst) {
          return `Your biggest limiting factor is <b>${worst.label}</b>. Key steps to improve: ① Maintain good credit history, ② increase combined applicant income, ③ lower the requested loan amount, ④ shorten the loan term, ⑤ add a co-applicant.`;
        }
      }
      return "To maximize approval chances: ① <b>Ensure Good credit history</b> (highest impact), ② add a co-applicant to boost total income, ③ request a lower loan amount relative to income, ④ choose a shorter term.";
    }

    // Top factors
    if (/factor|important|matter|affect|weight|key|main|primary/.test(query)) {
      const top = FEATURE_RANKING.slice(0, 3).map(f => f[0]).join(', ');
      return `The primary drivers of the decision are: <b>${top}</b>. Good credit history provides the single largest positive signal in the classification model.`;
    }

    // Approval / Prediction query
    if (/approve|reject|will i|will this|predict|chance|odds|verdict|decision|result|probability/.test(query)) {
      const curr = lastResult ? lastResult : { applicant: readApplicant(), result: scoreApplicant(readApplicant()) };
      const { result } = curr;
      const verdict = result.approved ? '<b style="color:var(--approve-light)">APPROVED ✓</b>' : '<b style="color:var(--reject-light)">REJECTED ✗</b>';
      const topNeg = result.contributions.filter(c => !c.positive).sort((a, b) => a.weight - b.weight)[0];
      const topPos = result.contributions.filter(c => c.positive).sort((a, b) => b.weight - a.weight)[0];
      const reason = result.approved
        ? (topPos ? `Strongest positive factor: <b>${topPos.label}</b>.` : '')
        : (topNeg ? `Main risk factor: <b>${topNeg.label}</b>.` : '');
      return `Current assessment is ${verdict} with an estimated <b>${Math.round(result.prob * 100)}%</b> approval probability. ${reason}`;
    }

    // Why was it approved / rejected
    if (/why/.test(query)) {
      const curr = lastResult ? lastResult.result : scoreApplicant(readApplicant());
      const top = [...curr.contributions].sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)).slice(0, 2);
      const desc = top.map(c => `${c.label} (${c.weight > 0 ? '+' : ''}${c.weight.toFixed(2)})`).join(' and ');
      return curr.approved
        ? `Approved because: <b>${desc}</b> provided sufficient confidence above the 50% threshold.`
        : `Rejected because: <b>${desc}</b> brought the overall score below the approval threshold.`;
    }

    // Loan-to-income ratio
    if (/ratio|debt.to.income|dti/.test(query)) {
      const a = lastResult ? lastResult.applicant : readApplicant();
      const annualLoan = (a.loanamt * 1000);
      const totalInc = Math.max(a.income + a.coincome, 1);
      const ratio = annualLoan / totalInc;
      return `Your loan-to-annual-income ratio is <b>${ratio.toFixed(1)}x</b> (₹${annualLoan.toLocaleString('en-IN')} loan vs ₹${totalInc.toLocaleString('en-IN')} combined annual income). A ratio below 4x is considered favorable.`;
    }

    return "I can answer: <b>Will this be approved?</b> · <b>Why?</b> · <b>What factors matter most?</b> · <b>How can I improve?</b> · <b>What if income was ₹90,000?</b> — feel free to ask!";
  }

  function handleSend() {
    const input = document.getElementById('chatInput');
    if (!input) return;
    const q = input.value.trim();
    if (!q) return;
    addMsg(q, 'user');
    input.value = '';

    const typing = addTypingIndicator();
    setTimeout(() => {
      if (typing) typing.remove();
      addMsg(agentAnswer(q), 'agent');
    }, 380 + Math.random() * 150);
  }

  const chatSend = document.getElementById('chatSend');
  const chatInput = document.getElementById('chatInput');
  if (chatSend) chatSend.addEventListener('click', handleSend);
  if (chatInput) {
    chatInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });
  }

  document.querySelectorAll('.suggestions button').forEach(btn => {
    btn.addEventListener('click', () => {
      if (chatInput) {
        chatInput.value = btn.dataset.q;
        handleSend();
      }
    });
  });

  // ══════════════════════════════════════════
  // 14. ACTIVE NAVIGATION TRACKING
  // ══════════════════════════════════════════
  const sections = [
    { id: 'console', navId: 'nav-application' },
    { id: 'agent',   navId: 'nav-agent' },
    { id: 'about',   navId: 'nav-about' },
  ];
  const navLinks = document.querySelectorAll('nav.top-nav a');

  function updateActiveNav() {
    const scrollY = window.scrollY + 120;
    let current = '';
    sections.forEach(s => {
      const el = document.getElementById(s.id);
      if (el && el.offsetTop <= scrollY) current = s.navId;
    });
    navLinks.forEach(a => {
      a.style.color = (a.id === current) ? 'var(--brass)' : '';
    });
  }
  window.addEventListener('scroll', updateActiveNav, { passive: true });

  // ══════════════════════════════════════════
  // 15. INITIALIZE LIVE PREDICTION ON LOAD
  // ══════════════════════════════════════════
  liveUpdate();

  // ══════════════════════════════════════════
  // 16. SHORTCUT "/" TO FOCUS CHAT
  // ══════════════════════════════════════════
  document.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      if (chatInput) chatInput.focus();
    }
  });

})();
