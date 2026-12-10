(function () {
  "use strict";

  /* =========================================================
     1. GLOBAL UI: NAV, PROGRESS BAR, TOAST, CLIPBOARD, KATEX
  ========================================================= */
  const navToggle = document.getElementById("navToggle");
  const primaryNav = document.getElementById("primaryNav");
  if (navToggle && primaryNav) {
    navToggle.addEventListener("click", function () {
      const open = primaryNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
  }

  const progressBar = document.getElementById("readingProgress");
  if (progressBar) {
    let ticking = false;
    window.addEventListener("scroll", function () {
      if (!ticking) {
        requestAnimationFrame(function () {
          const top = window.scrollY || document.documentElement.scrollTop;
          const max = document.documentElement.scrollHeight - window.innerHeight;
          const ratio = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
          progressBar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }

  const toastEl = document.getElementById("toast");
  const toastMsg = document.getElementById("toastMsg");
  let toastTimer = null;

  function showToast(msg, isError) {
    if (!toastEl || !toastMsg) return;
    toastMsg.textContent = msg;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-visible"); }, 2600);
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  async function copyText(text, okMsg) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      } else {
        ok = fallbackCopy(text);
      }
    } catch (e) {
      ok = fallbackCopy(text);
    }
    showToast(ok ? (okMsg || "คัดลอกเรียบร้อยแล้ว") : "ไม่สามารถคัดลอกอัตโนมัติได้", !ok);
  }

  function fallbackFormatMath(rootEl) {
    if (window.renderMathInElement) return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.indexOf("$") !== -1) nodes.push(node);
    }
    nodes.forEach(function (n) {
      n.nodeValue = n.nodeValue
        .replace(/\$\$/g, "").replace(/\$/g, "")
        .replace(/\\mathbb\{R\}/g, "ℝ").replace(/\\mathbb\{Z\}/g, "ℤ").replace(/\\mathbb\{C\}/g, "ℂ")
        .replace(/\\Delta/g, "Δ").replace(/\\neq/g, "≠").replace(/\\le/g, "≤").replace(/\\ge/g, "≥")
        .replace(/\\implies/g, "⇒").replace(/\\iff/g, "⇔").replace(/\\forall/g, "∀").replace(/\\exists/g, "∃")
        .replace(/\\in/g, "∈").replace(/\\notin/g, "∉").replace(/\\subset/g, "⊂").replace(/\\subseteq/g, "⊆")
        .replace(/\\setminus/g, "\\").replace(/\\cong/g, "≅").replace(/\\simeq/g, "≃").replace(/\\sim/g, "~")
        .replace(/\\infty/g, "∞").replace(/\\cdot/g, "·").replace(/\\times/g, "×").replace(/\\pm/g, "±")
        .replace(/\\pi/g, "π").replace(/\\theta/g, "θ").replace(/\\lambda/g, "λ").replace(/\\neg/g, "¬")
        .replace(/\\mid/g, "|").replace(/\\quad|\\qquad|\\;/g, " ");
    });
  }

  function renderMath(el) {
    const target = el || document.body;
    if (typeof window.renderMathInElement === "function") {
      try {
        window.renderMathInElement(target, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false }
          ],
          throwOnError: false
        });
      } catch (e) {
        fallbackFormatMath(target);
      }
    } else {
      fallbackFormatMath(target);
    }
  }

  /* =========================================================
     2. SHARED MATH ENGINE (CUBIC & GENERAL POLYNOMIALS)
  ========================================================= */
  function computeF(x, y) {
    const b = x * (x * x - 3 * y * y);
    return x * x + y * y + 3 * Math.cbrt((b * b) / 4);
  }

  function solveDepressedCubic(A, B) {
    const delta = -4 * A * A * A - 27 * B * B;
    const eps = 1e-8;
    let roots = [];
    let type = "";

    if (Math.abs(A) < eps && Math.abs(B) < eps) {
      roots = [0]; type = "triple";
    } else if (delta > eps) {
      const r = 2 * Math.sqrt(-A / 3);
      const arg = Math.max(-1, Math.min(1, ((3 * B) / (2 * A)) * Math.sqrt(-3 / A)));
      const phi = Math.acos(arg) / 3;
      roots = [
        r * Math.cos(phi),
        r * Math.cos(phi - (2 * Math.PI) / 3),
        r * Math.cos(phi - (4 * Math.PI) / 3)
      ].sort(function (u, v) { return u - v; });
      type = "three";
    } else if (Math.abs(delta) <= eps) {
      roots = [-(3 * B) / (2 * A), (3 * B) / A].sort(function (u, v) { return u - v; });
      type = "double";
    } else {
      const disc = (B * B) / 4 + (A * A * A) / 27;
      const sq = Math.sqrt(Math.max(0, disc));
      roots = [Math.cbrt(-B / 2 + sq) + Math.cbrt(-B / 2 - sq)];
      type = "one";
    }
    return { delta: delta, roots: roots, type: type };
  }

  function formatPolyStr(c3, c2, c1, c0) {
    const parts = [];
    function addTerm(coef, sym) {
      if (Math.abs(coef) < 1e-10) return;
      const sign = coef >= 0 ? (parts.length ? " + " : "") : (parts.length ? " - " : "-");
      const abs = Math.abs(coef);
      const numStr = (sym && Math.abs(abs - 1) < 1e-10) ? "" : Number(abs.toFixed(4));
      parts.push(sign + numStr + sym);
    }
    addTerm(c3, "x³"); addTerm(c2, "x²"); addTerm(c1, "x"); addTerm(c0, "");
    return (parts.length ? parts.join("") : "0") + " = 0";
  }

  function solveGeneralPolynomial(c3, c2, c1, c0) {
    const eps = 1e-10;
    if (Math.abs(c3) > eps) {
      const a = c3, b = c2, c = c1, d = c0;
      const shift = -b / (3 * a);
      const A = (3 * a * c - b * b) / (3 * a * a);
      const B = (2 * b * b * b - 9 * a * b * c + 27 * a * a * d) / (27 * a * a * a);
      const res = solveDepressedCubic(A, B);
      const roots = res.roots.map(function (p) { return p + shift; });
      const sym = (Math.abs(c2) < eps && Math.abs(c0) < eps) ? "ฟังก์ชันคี่ (Odd)" : "ไม่สมมาตรมาตรฐาน";
      return {
        degree: 3, eqStr: formatPolyStr(c3, c2, c1, c0), symmetry: sym,
        disc: res.delta, roots: roots,
        classification: res.type === "three" ? "มีรากจริงแตกต่างกัน 3 ค่า (Δ > 0)"
          : res.type === "double" ? "มีรากจริงแตกต่างกัน 2 ค่า (รากซ้ำสอง, Δ = 0)"
          : res.type === "triple" ? "มีรากจริง 1 ค่า (รากสามซ้ำ, A = B = 0)"
          : "มีรากจริง 1 ค่า และรากเชิงซ้อนสังยุค 2 ค่า (Δ < 0)",
        steps: [
          "1. รูปมาตรฐาน: " + formatPolyStr(c3, c2, c1, c0) + " (ดีกรี 3)",
          "2. เลื่อนตัวแปร x = p + (" + shift.toFixed(4) + ") เพื่อกำจัดพจน์ x²",
          "3. รูป Depressed Cubic: p³ + (" + A.toFixed(4) + ")p + (" + B.toFixed(4) + ") = 0",
          "4. คำนวณ Discriminant: Δ = -4A³ - 27B² = " + res.delta.toFixed(4),
          "5. หาราก p แล้วแปลงกลับ x = p + (" + shift.toFixed(4) + ") ได้รากจริง: " + roots.map(function (r) { return r.toFixed(4); }).join(", ")
        ]
      };
    }
    if (Math.abs(c2) > eps) {
      const a = c2, b = c1, c = c0;
      const disc = b * b - 4 * a * c;
      let roots = [], cls = "";
      if (disc > eps) {
        const sq = Math.sqrt(disc);
        roots = [(-b - sq) / (2 * a), (-b + sq) / (2 * a)].sort(function (u, v) { return u - v; });
        cls = "มีรากจริงแตกต่างกัน 2 ค่า (Δ > 0)";
      } else if (Math.abs(disc) <= eps) {
        roots = [-b / (2 * a)]; cls = "มีรากจริง 1 ค่า (รากซ้ำสอง, Δ = 0)";
      } else {
        roots = []; cls = "ไม่มีรากจริง (มีรากเชิงซ้อนสังยุค 2 ค่า, Δ < 0)";
      }
      return {
        degree: 2, eqStr: formatPolyStr(0, c2, c1, c0),
        symmetry: Math.abs(c1) < eps ? "ฟังก์ชันคู่ (Even)" : "สมมาตรรอบแกน x = " + (-b / (2 * a)).toFixed(3),
        disc: disc, roots: roots, classification: cls,
        steps: [
          "1. สมการกำลังสอง: " + formatPolyStr(0, c2, c1, c0),
          "2. คำนวณ Discriminant: Δ = b² - 4ac = " + disc.toFixed(4),
          "3. ใช้สูตร x = (-b ± √Δ) / (2a)",
          "4. รากจริง: " + (roots.length ? roots.map(function (r) { return r.toFixed(4); }).join(", ") : "ไม่มีใน ℝ")
        ]
      };
    }
    if (Math.abs(c1) > eps) {
      const r = -c0 / c1;
      return {
        degree: 1, eqStr: formatPolyStr(0, 0, c1, c0),
        symmetry: Math.abs(c0) < eps ? "ฟังก์ชันคี่ (Odd)" : "เชิงเส้นทั่วไป",
        disc: null, roots: [r], classification: "สมการเชิงเส้น: มีรากจริง 1 ค่า",
        steps: ["1. สมการเชิงเส้น: " + formatPolyStr(0, 0, c1, c0), "2. แก้ได้ x = " + r.toFixed(4)]
      };
    }
    return {
      degree: 0, eqStr: formatPolyStr(0, 0, 0, c0), symmetry: "ฟังก์ชันคงที่",
      disc: null, roots: [],
      classification: Math.abs(c0) < eps ? "เอกลักษณ์ 0 = 0 (ทุกจำนวนจริงเป็นคำตอบ)" : "สมการขัดแย้ง (ไม่มีคำตอบ)",
      steps: ["สมการไม่มีตัวแปร x (ดีกรี 0)"]
    };
  }

  /* =========================================================
     3. PAGE MODULE: PRINCIPLES (principles.html)
  ========================================================= */
  function initPrinciplesPage() {
    const grid = document.getElementById("principlesGrid");
    if (!grid) return;

    const PRINCIPLES = [
      {
        id: "01", name: "Principle of Understanding",
        th: "เข้าใจความหมาย นิยาม และโครงสร้างของแนวคิดก่อนจดจำสูตรคำนวณ",
        en: "Understand the meaning, definitions, and underlying structure before memorizing any formula.",
        example: "แทนที่จะจำสูตร Discriminant Δ = -4A³ - 27B² เฉย ๆ ให้เข้าใจว่ามันมาจากการตรวจสอบเครื่องหมายผลคูณของค่าสุดขีด f(p+)f(p-) ของพหุนามกำลังสาม",
        why: "เมื่อเข้าใจที่มา แม้ลืมสูตรกลางทางก็สามารถสร้างสูตรขึ้นมาใหม่ได้ และรู้ทันทีว่าสูตรนั้นใช้ไม่ได้ในกรณีใด"
      },
      {
        id: "02", name: "Principle of Verification",
        th: "ตรวจสอบทุกสมมติฐานและการคำนวณทุกขั้นตอนก่อนยอมรับข้อสรุปใด ๆ",
        en: "Verify every assumption, algebraic step, and boundary case before accepting a conclusion.",
        example: "ใน P-02 ก่อนเปลี่ยนเป็น Affine Chart x = a/c ต้องพิสูจน์ก่อนว่ากรณี Δ ≥ 0 ไม่มีจุดใดที่ c = 0 เพื่อป้องกันการหารด้วยศูนย์",
        why: "ความผิดพลาดเพียงจุดเล็ก ๆ เช่น ลืมเช็คตัวส่วนเป็นศูนย์ สามารถทำให้บทพิสูจน์ทั้งหน้าพังทลายได้"
      },
      {
        id: "03", name: "Principle of Logical Consistency",
        th: "เหตุผลทุกบรรทัดต้องเชื่อมโยงกันอย่างสอดคล้อง ไม่มีช่องว่างหรือการกระโดดข้ามขั้น",
        en: "Every inferential step must remain logically consistent without hidden leaps or contradictions.",
        example: "เมื่อสรุปว่าบริเวณ R₃ ใน RP² เป็น Contractible ต้องแสดงทั้งความต่อเนื่องของ Homotopy บน V และความเป็น Homeomorphism ระหว่าง V กับ R₃",
        why: "คณิตศาสตร์วัดความน่าเชื่อถือจากความแน่นหนาของห่วงโซ่เหตุผล ไม่ใช่จากความมั่นใจของผู้พูด"
      },
      {
        id: "04", name: "Principle of Counterexamples",
        th: "พยายามหักล้างข้อสันนิษฐานด้วยตัวอย่างโต้แย้งและกรณีขอบเขตอยู่เสมอ",
        en: "Actively test claims against edge cases and search for counterexamples.",
        example: "หากมีคนอ้างว่า 'ทุกจำนวนจริง x ทำให้ x² > x' เพียงลอง x = 0.5 จะได้ 0.25 < 0.5 ซึ่งหักล้างข้ออ้างได้ทันที",
        why: "ตัวอย่างสนับสนุนนับพันไม่สามารถพิสูจน์ข้อความทั่วไปได้ แต่ตัวอย่างโต้แย้งเพียงหนึ่งเดียวเปิดเผยจุดอ่อนของข้อสันนิษฐานได้ทันที"
      },
      {
        id: "05", name: "Principle of Mathematical Precision",
        th: "ระบุนิยาม ตัวแปร โดเมน เงื่อนไข และขอบเขตของทฤษฎีให้ชัดเจนทุกครั้ง",
        en: "State every definition, variable domain, condition, and scope with complete precision.",
        example: "ในสมการ p³ + (a²+m²-c²)p + a(a²-3m²) = 0 ต้องระบุชัดว่า a, m, c, p ∈ ℝ และ (a,m,c) ≠ (0,0,0) เพื่อให้เกิดจุดใน RP² อย่างถูกต้อง",
        why: "สูตรเดียวกันอาจจริงในจำนวนจริงแต่เปลี่ยนพฤติกรรมในจำนวนเชิงซ้อน ความแม่นยำของขอบเขตช่วยป้องกันการสรุปเกินจริง"
      },
      {
        id: "06", name: "Principle of Independent Thinking",
        th: "สนับสนุนการตั้งคำถาม การมองปัญหาจากหลายมุม และการทดลองพัฒนาแนวคิดด้วยตนเอง",
        en: "Encourage questioning, multi-perspective exploration, and independent mathematical thinking.",
        example: "ทดลองเชื่อมโยงพีชคณิตของสมการกำลังสามเข้ากับเรขาคณิตโปรเจกทีฟและทอพอโลยี เพื่อมองเห็นรูปร่าง 6 แฉกของบริเวณรากจริง",
        why: "การคิดด้วยตนเองเปลี่ยนผู้เรียนจากการทำตามแบบฝึกหัดซ้ำ ๆ ให้กลายเป็นผู้สร้างความเข้าใจและแนวคิดใหม่ที่มีเหตุผลรองรับ"
      }
    ];

    grid.innerHTML = PRINCIPLES.map(function (p) {
      return (
        '<article class="card" style="margin-bottom:0;">' +
          '<span class="badge badge--gold en">PRINCIPLE ' + p.id + '</span>' +
          '<h2 class="en" style="font-size:1.2rem; margin:0.65rem 0 0.35rem; color:var(--text);">' + p.name + '</h2>' +
          '<p style="margin:0 0 0.45rem;">' + p.th + '</p>' +
          '<p class="en" style="margin:0 0 0.85rem; color:var(--purple); font-size:0.9rem;">' + p.en + '</p>' +
          '<div class="subcard" style="margin-bottom:0.65rem;">' +
            '<div style="font-size:0.78rem; color:var(--gold); font-weight:600; margin-bottom:0.2rem;">ตัวอย่างการนำไปใช้</div>' +
            '<div style="font-size:0.9rem; color:var(--text-muted);">' + p.example + '</div>' +
          '</div>' +
          '<div style="font-size:0.88rem; color:var(--text-muted);"><strong style="color:var(--green);">เหตุผลที่สำคัญ:</strong> ' + p.why + '</div>' +
        '</article>'
      );
    }).join("");
  }

  /* =========================================================
     4. PAGE MODULE: LEARN & DICTIONARY (learn.html)
  ========================================================= */
  function initLearnPage() {
    const navList = document.getElementById("lessonNavList");
    const contentEl = document.getElementById("lessonContent");
    if (!navList || !contentEl) return;

    const LESSONS = [
      {
        id: "algebra", cat: "Algebra",
        title: "โครงสร้างพหุนามและทฤษฎีบทตัวประกอบ (Polynomials & Factor Theorem)",
        intro: "พีชคณิตคือภาษาสำหรับอธิบายความสัมพันธ์เชิงโครงสร้างของจำนวน การเข้าใจพหุนามและการแยกตัวประกอบเป็นรากฐานสำคัญของสมการทุกดีกรี",
        def: "พหุนามดีกรี $n$ บน $\\mathbb{R}$ คือ $P(x) = a_n x^n + \\dots + a_1 x + a_0$ โดย $a_i \\in \\mathbb{R}$ และ $a_n \\neq 0$",
        principle: "การหาค่ารากของพหุนามสมมูลกับการแยกพหุนามออกเป็นตัวประกอบเชิงเส้น $(x - r)$",
        formula: "$$P(x) = (x - r)Q(x) + P(r), \\qquad P(r) = 0 \\iff (x - r) \\mid P(x)$$",
        derivation: "เมื่อหาร $P(x)$ ด้วย $(x - r)$ เศษเหลือ $R$ เป็นค่าคงที่ เขียนได้ $P(x) = (x - r)Q(x) + R$ แทน $x = r$ ได้ $R = P(r)$",
        example: "$P(x) = x^3 - 6x^2 + 11x - 6$: ทดสอบ $x=1$ ได้ $P(1)=0$ หารสังเคราะห์ได้ $x^2 - 5x + 6 = (x-2)(x-3)$ จึงได้ $(x-1)(x-2)(x-3)$",
        proof: "ขาไป: ถ้า $P(r)=0$ จะได้ $P(x)=(x-r)Q(x)$ จึงหารลงตัว ขากลับ: ถ้า $(x-r)\\mid P(x)$ มี $Q(x)$ ที่ $P(x)=(x-r)Q(x)$ แทน $x=r$ ได้ $P(r)=0$",
        mistakes: "ลืมตรวจสอบ $a_n \\neq 0$ เมื่อระบุระดับดีกรี หรือเหมารวมว่าพหุนามไร้รากจริงจะแยกตัวประกอบไม่ได้ (เช่น $x^4+4=(x^2-2x+2)(x^2+2x+2)$)",
        exerciseQ: "ตรวจสอบว่า $(x + 2)$ เป็นตัวประกอบของ $P(x) = x^3 + 3x^2 - 4$ หรือไม่ และแยกตัวประกอบให้สมบูรณ์",
        exerciseA: "$P(-2) = -8 + 12 - 4 = 0$ เป็นตัวประกอบ หารได้ $x^2 + x - 2 = (x+2)(x-1)$ คำตอบคือ $(x+2)^2(x-1)$",
        summary: "รากของพหุนามและตัวประกอบเชิงเส้นคือสิ่งเดียวกัน ช่วยลดดีกรีของปัญหาซับซ้อนให้เล็กลงทีละขั้น"
      },
      {
        id: "equations", cat: "Equations",
        title: "การลดรูปสมการกำลังสาม (Depressed Cubic & Tschirnhaus Shift)",
        intro: "สมการกำลังสามทั่วไป $ax^3 + bx^2 + cx + d = 0$ สามารถกำจัดพจน์ $x^2$ ได้ด้วยการเลื่อนแกนตัวแปร ซึ่งเป็นรูปแบบมาตรฐานของงาน P-02",
        def: "Depressed Cubic คือสมการกำลังสามที่ไม่มีพจน์กำลังสอง: $p^3 + Ap + B = 0$ โดย $A, B \\in \\mathbb{R}$",
        principle: "การเลื่อนพิกัด $x = p - \\frac{b}{3a}$ ย้ายจุดเปลี่ยนเว้าของกราฟพหุนามกำลังสามมาอยู่บนแกน $p = 0$",
        formula: "$$x = p - \\frac{b}{3a} \\implies p^3 + Ap + B = 0, \\quad A = \\frac{3ac - b^2}{3a^2}, \\quad B = \\frac{2b^3 - 9abc + 27a^2 d}{27a^3}$$",
        derivation: "หารด้วย $a \\neq 0$ แล้วแทน $x = p + h$ สัมประสิทธิ์หน้า $p^2$ คือ $3h + \\frac{b}{a}$ ตั้งเท่ากับ $0$ ได้ $h = -\\frac{b}{3a}$",
        example: "$x^3 - 3x^2 + 4 = 0$: แทน $x = p + 1$ ได้ $p^3 - 3p + 2 = (p-1)^2(p+2) = 0$ ดังนั้น $x = 2$ (รากซ้ำสอง) และ $x = -1$",
        proof: "เมื่อกระจาย $(p - \\frac{b}{3a})^3 + \\frac{b}{a}(p - \\frac{b}{3a})^2$ พจน์ $p^2$ ตัดกันเป็น $0$ เสมอสำหรับทุก $a \\neq 0$",
        mistakes: "ลืมย้อนค่ากลับจาก $p$ ไปเป็น $x = p - \\frac{b}{3a}$ หลังแก้สมการเสร็จ",
        exerciseQ: "เปลี่ยน $x^3 + 6x^2 + 12x + 7 = 0$ เป็น Depressed Cubic และหารากจริง",
        exerciseA: "แทน $x = p - 2$ ได้ $p^3 - 1 = 0 \\implies p = 1 \\implies x = -1$",
        summary: "การเปลี่ยนตัวแปรอย่างมีเหตุผลช่วยลดความซับซ้อนของสมการโดยไม่สูญเสียข้อมูลของรากเดิม"
      },
      {
        id: "functions", cat: "Functions",
        title: "ฟังก์ชันหนึ่งต่อหนึ่ง ทั่วถึง และอินเวอร์ส (Bijections & Inverses)",
        intro: "ฟังก์ชันคือกลไกจับคู่อย่างมีระเบียบระหว่างสองเซต การเข้าใจ Injective และ Surjective ทำให้รู้ว่าเมื่อใดจึงย้อนกลับกระบวนการได้",
        def: "$f: A \\to B$ เป็น Injective ถ้า $f(x_1)=f(x_2) \\implies x_1=x_2$ และ Surjective ถ้า $\\forall y \\in B, \\exists x \\in A, f(x)=y$",
        principle: "ฟังก์ชัน $f: A \\to B$ มีอินเวอร์ส $f^{-1}: B \\to A$ ก็ต่อเมื่อ $f$ เป็น Bijective",
        formula: "$$f^{-1}(f(x)) = x \\;(\\forall x \\in A), \\qquad f(f^{-1}(y)) = y \\;(\\forall y \\in B)$$",
        derivation: "ความทั่วถึงรับประกันว่าทุกสมาชิกใน $B$ มีคู่ย้อนกลับ และความหนึ่งต่อหนึ่งรับประกันว่าคู่ย้อนกลับมีได้เพียงตัวเดียว",
        example: "$f: \\mathbb{R} \\to \\mathbb{R}, f(x) = 2x - 3$ เป็นทั้ง Injective และ Surjective จึงมี $f^{-1}(y) = \\frac{y+3}{2}$",
        proof: "ถ้ามี $g$ ที่ $g \\circ f = \\mathrm{id}_A$ และ $f \\circ g = \\mathrm{id}_B$: $f(x_1)=f(x_2) \\implies x_1=x_2$ และทุก $y \\in B$ มี $x=g(y)$ ที่ $f(x)=y$",
        mistakes: "ลืมตรวจสอบโดเมนและโคโดเมน เช่น $f(x) = x^2$ ไม่เป็น Bijective บน $\\mathbb{R} \\to \\mathbb{R}$",
        exerciseQ: "ฟังก์ชัน $f: \\mathbb{R} \\to \\mathbb{R}, f(x) = x^3 + x$ เป็น Injective หรือไม่?",
        exerciseA: "เป็น เพราะ $f'(x) = 3x^2 + 1 > 0$ ทุก $x \\in \\mathbb{R}$ จึงเพิ่มโดยแท้",
        summary: "การระบุโดเมนและโคโดเมนคือส่วนหนึ่งของนิยามฟังก์ชันและกำหนดว่าอินเวอร์สมีอยู่จริงหรือไม่"
      },
      {
        id: "geometry", cat: "Geometry",
        title: "พิกัดเอกพันธุ์และระนาบโปรเจกทีฟจริง (Homogeneous Coordinates & RP²)",
        intro: "ในระนาบโปรเจกทีฟจริง $\\mathbb{R}P^2$ ทุกเส้นตรงที่ต่างกันสองเส้นจะตัดกันเสมอ รวมถึงเส้นขนานที่ตัดกัน ณ จุดที่ระยะอนันต์",
        def: "$\\mathbb{R}P^2 = (\\mathbb{R}^3 \\setminus \\{(0,0,0)\\}) / \\sim$ โดย $(a,m,c) \\sim (\\lambda a, \\lambda m, \\lambda c)$ ทุก $\\lambda \\neq 0$ แทนด้วย $[a:m:c]$",
        principle: "จุดใน $\\mathbb{R}P^2$ คือเส้นตรงผ่านจุดกำเนิดใน $\\mathbb{R}^3$ และส่วนที่ $c \\neq 0$ สมมูลกับ $\\mathbb{R}^2$ ผ่าน $x=a/c, y=m/c$",
        formula: "$$[a:m:c] = \\left[\\frac{a}{c} : \\frac{m}{c} : 1\\right] \\quad (c \\neq 0)$$",
        derivation: "เมื่อคูณด้วย $\\lambda = 1/c$ ทุกเส้นตรงที่ไม่ขนานระนาบ $c=0$ จะตัดระนาบ $c=1$ ที่จุดเดียวคือ $(a/c, m/c, 1)$",
        example: "เส้นขนาน $Y - 2X - Z = 0$ และ $Y - 2X + 3Z = 0$ ลบกันได้ $Z = 0, Y = 2X$ จุดตัดที่ระยะอนันต์คือ $[1:2:0]$",
        proof: "ความสัมพันธ์ $\\sim$ เป็นความสัมพันธ์สมมูล และสมการเอกพันธุ์ $F(\\lambda v) = \\lambda^k F(v) = 0$ นิยามเซตศูนย์บน $\\mathbb{R}P^2$ ได้ดี",
        mistakes: "นำจุดกำเนิด $(0,0,0)$ มาเขียนเป็น $[0:0:0]$ ซึ่งไม่นิยามใน $\\mathbb{R}P^2$",
        exerciseQ: "จุด $[2:-4:2]$ และ $[-1:2:-1]$ เป็นจุดเดียวกันใน $\\mathbb{R}P^2$ หรือไม่?",
        exerciseA: "เป็นจุดเดียวกัน เพราะ $(-1,2,-1) = -\\frac{1}{2}(2,-4,2)$",
        summary: "พิกัดเอกพันธุ์ทำให้สมการเอกพันธุ์อย่าง P-02 ลดมิติจาก 3 ตัวแปรลงเป็นระนาบ 2 มิติได้"
      },
      {
        id: "trigonometry", cat: "Trigonometry",
        title: "เอกลักษณ์มุมสามเท่ากับรากจริงสามค่า (Triple-Angle & Cubic Roots)",
        intro: "เมื่อสมการกำลังสามมี $\\Delta > 0$ เอกลักษณ์ตรีโกณมิติมุมสามเท่าให้รากจริงทั้งสามค่าออกมาโดยไม่ต้องผ่านรากจำนวนเชิงซ้อน",
        def: "เอกลักษณ์มุมสามเท่าเชื่อมโยง $\\cos(3\\theta)$ กับพหุนามกำลังสามของ $\\cos\\theta$",
        principle: "การแทน $p = 2\\sqrt{-A/3}\\cos\\theta$ เปลี่ยน $p^3 + Ap + B = 0$ เป็น $\\cos(3\\theta) = K$",
        formula: "$$\\cos(3\\theta) = 4\\cos^3\\theta - 3\\cos\\theta$$",
        derivation: "$\\cos(2\\theta+\\theta) = (2\\cos^2\\theta - 1)\\cos\\theta - 2(1-\\cos^2\\theta)\\cos\\theta = 4\\cos^3\\theta - 3\\cos\\theta$",
        example: "แก้ $p^3 - 3p - 1 = 0$: แทน $p = 2\\cos\\theta$ ได้ $\\cos(3\\theta) = \\frac{1}{2}$ จึงได้ $p_k = 2\\cos(\\frac{\\pi}{9} + \\frac{2\\pi k}{3})$",
        proof: "เมื่อ $\\Delta > 0$ จะได้ $|\\frac{3B}{2A}\\sqrt{-\\frac{3}{A}}| = \\sqrt{\\frac{27B^2}{-4A^3}} < 1$ จึงมีมุมจริง $\\phi$ ให้รากจริง 3 ค่าเสมอ",
        mistakes: "ใช้สูตรโดยไม่เช็ค $A < 0$ และ $\\Delta > 0$ ทำให้ค่าใน $\\arccos$ เกินช่วง $[-1, 1]$",
        exerciseQ: "เขียนสมการพหุนามที่ $x = \\cos(20^\\circ)$ เป็นรากโดยใช้ $\\cos(60^\\circ) = 1/2$",
        exerciseA: "$4x^3 - 3x = \\frac{1}{2} \\implies 8x^3 - 6x - 1 = 0$",
        summary: "ตรีโกณมิติเป็นเครื่องมือสำคัญในการคำนวณรากจริงทั้งสามค่าของสมการกำลังสาม"
      },
      {
        id: "calculus", cat: "Calculus",
        title: "อนุพันธ์ จุดวิกฤต และที่มาของ Discriminant สมการกำลังสาม",
        intro: "แคลคูลัสอธิบายเชิงภาพว่าเหตุใด $\\Delta = -4A^3 - 27B^2 > 0$ จึงสมมูลกับการมีรากจริงแตกต่างกัน 3 ค่า",
        def: "จุดวิกฤตของฟังก์ชันหาอนุพันธ์ได้ $f$ คือค่า $p_0$ ที่ $f'(p_0) = 0$",
        principle: "พหุนามกำลังสามตัดแกน $X$ สามจุดก็ต่อเมื่อจุดสูงสุดสัมพัทธ์อยู่เหนือแกน $X$ และจุดต่ำสุดสัมพัทธ์อยู่ใต้แกน $X$",
        formula: "$$f(p) = p^3 + Ap + B, \\quad f'(p) = 3p^2 + A, \\quad f(p_+)f(p_-) = B^2 + \\frac{4A^3}{27} = -\\frac{\\Delta}{27}$$",
        derivation: "เมื่อ $A < 0$ จุดวิกฤตคือ $p_\\pm = \\pm\\sqrt{-A/3}$ แทนค่าแล้วคูณกันได้ $f(p_+)f(p_-) = B^2 + \\frac{4A^3}{27} = -\\frac{\\Delta}{27}$",
        example: "$f(p) = p^3 - 3p + 1$: จุดวิกฤต $p=\\pm 1$ ได้ $f(-1)=3 > 0$ และ $f(1)=-1 < 0$ จึงตัดแกน $X$ 3 จุด ตรงกับ $\\Delta = 81 > 0$",
        proof: "ถ้า $A \\ge 0$ ได้ $f'(p) \\ge 0$ จึงมีรากจริงเดียว ถ้า $A < 0$ มี 3 รากจริงแตกต่างกัน $\\iff f(p_-) > 0 > f(p_+) \\iff \\Delta > 0$",
        mistakes: "เข้าใจผิดว่า $f'(p_0)=0$ ต้องเป็นจุดสุดขีดเสมอ (เช่น $f(p)=p^3$ มี $f'(0)=0$ แต่เป็นจุดเปลี่ยนเว้า)",
        exerciseQ: "หาค่า $B$ ทั้งหมดที่ทำให้ $p^3 - 12p + B = 0$ มีรากจริงแตกต่างกัน 3 ค่า",
        exerciseA: "จุดวิกฤต $p=\\pm 2$ ต้องให้ $f(-2)=16+B > 0$ และ $f(2)=-16+B < 0$ จึงได้ $-16 < B < 16$",
        summary: "แคลคูลัสเปลี่ยนสูตรพีชคณิต $\\Delta$ ให้กลายเป็นภาพเรขาคณิตของยอดเขากับหุบเขาที่คร่อมแกน $X$"
      },
      {
        id: "number-theory", cat: "Number Theory",
        title: "การหารลงตัวและขั้นตอนวิธีของยุคลิด (Divisibility & Euclidean Algorithm)",
        intro: "ทฤษฎีจำนวนศึกษาสมบัติของจำนวนเต็ม ขั้นตอนวิธีของยุคลิดคือรากฐานของการหา ห.ร.ม. อย่างมีประสิทธิภาพ",
        def: "$d \\mid n$ หมายถึงมีจำนวนเต็ม $k$ ที่ $n = dk$",
        principle: "ตัวหารร่วมมากของ $a$ และ $b$ เท่ากับตัวหารร่วมมากของ $b$ และเศษเหลือจากการหาร $a$ ด้วย $b$",
        formula: "$$a = bq + r \\;(0 \\le r < b) \\implies \\gcd(a, b) = \\gcd(b, r)$$",
        derivation: "ทุกตัวหารร่วมของ $a, b$ หาร $r = a - bq$ ลงตัว และทุกตัวหารร่วมของ $b, r$ หาร $a = bq + r$ ลงตัว",
        example: "$\\gcd(252, 105)$: $252 = 2(105) + 42$, $105 = 2(42) + 21$, $42 = 2(21) + 0$ ดังนั้น $\\gcd = 21$",
        proof: "ลำดับเศษเหลือ $b > r_1 > r_2 > \\dots \\ge 0$ ลดลงโดยแท้ จึงต้องถึง $0$ ในจำนวนขั้นจำกัดโดย Well-Ordering Principle",
        mistakes: "สรุปผิดว่า $\\gcd(a, 0) = 0$ ที่ถูกคือ $\\gcd(a, 0) = |a|$ เมื่อ $a \\neq 0$",
        exerciseQ: "จงหา $\\gcd(168, 70)$ ด้วยขั้นตอนวิธีของยุคลิด",
        exerciseA: "$168 = 2(70) + 28$, $70 = 2(28) + 14$, $28 = 2(14) + 0$ ตอบ $14$",
        summary: "การลดขนาดปัญหาโดยรักษาสมบัติคงตัวคือหัวใจของทั้งทฤษฎีจำนวนและวิทยาการคอมพิวเตอร์"
      },
      {
        id: "logic", cat: "Mathematical Logic",
        title: "ตรรกศาสตร์การพิสูจน์: แย้งสลับที่และตัวอย่างโต้แย้ง (Proof Logic)",
        intro: "ความเข้าใจประพจน์เงื่อนไข ตัวบ่งปริมาณ และความสมมูลทางตรรกะคือเกราะป้องกันเหตุผลวิบัติในการพิสูจน์",
        def: "$P \\implies Q$ เป็นเท็จเพียงกรณีเดียวคือ $P$ จริงและ $Q$ เท็จ",
        principle: "ใช้ $(P \\implies Q) \\equiv (\\neg Q \\implies \\neg P)$ ในการพิสูจน์แย้งสลับที่ และ $\\neg(\\forall x, P(x)) \\equiv \\exists x, \\neg P(x)$ เพื่อหักล้าง",
        formula: "$$(P \\implies Q) \\equiv (\\neg Q \\implies \\neg P), \\qquad \\neg(\\forall x \\in S, P(x)) \\equiv (\\exists x \\in S, \\neg P(x))$$",
        derivation: "ตรวจสอบตารางค่าความจริงครบ 4 กรณี พบว่าทั้งสองฝั่งมีค่าความจริงตรงกันทุกกรณี",
        example: "พิสูจน์ว่าถ้า $n^2$ คู่ แล้ว $n$ คู่: สมมติ $n = 2k+1$ (คี่) จะได้ $n^2 = 2(2k^2+2k)+1$ (คี่)",
        proof: "ความสมมูลเชิงตรรกะรับประกันว่าการพิสูจน์ $\\neg Q \\implies \\neg P$ สมบูรณ์เทียบเท่า $P \\implies Q$",
        mistakes: "สับสนระหว่างบทกลับ ($Q \\implies P$) กับแย้งสลับที่ ($\\neg Q \\implies \\neg P$)",
        exerciseQ: "เขียนนิเสธของ 'สำหรับทุกจำนวนจริง $x$ มีจำนวนจริง $y$ ที่ $x + y = 0$'",
        exerciseA: "'มีจำนวนจริง $x$ ที่สำหรับทุกจำนวนจริง $y$, $x + y \\neq 0$' (ซึ่งเป็นเท็จ)",
        summary: "การเลือกโครงสร้างตรรกะที่เหมาะกับโจทย์ทำให้บทพิสูจน์กระชับและตรวจสอบได้ง่าย"
      },
      {
        id: "linear-algebra", cat: "Linear Algebra",
        title: "ความเป็นอิสระเชิงเส้นและดีเทอร์มิแนนต์ (Linear Independence & Determinants)",
        intro: "พีชคณิตเชิงเส้นอธิบายการแปลงเชิงเส้นและเรขาคณิตในมิติสูง เชื่อมโยงโดยตรงกับระบบสมการและพิกัดโปรเจกทีฟ",
        def: "$v_1, \\dots, v_k$ เป็นอิสระเชิงเส้นถ้า $c_1 v_1 + \\dots + c_k v_k = 0 \\implies c_1 = \\dots = c_k = 0$",
        principle: "เมทริกซ์จัตุรัส $M$ ผกผันได้ก็ต่อเมื่อคอลัมน์เป็นอิสระเชิงเส้นและ $\\det(M) \\neq 0$",
        formula: "$$\\det\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc, \\qquad M^{-1} = \\frac{1}{ad-bc}\\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}$$",
        derivation: "ใน $\\mathbb{R}^2$ ค่า $|ad - bc|$ คือพื้นที่รูปสี่เหลี่ยมด้านขนานของเวกเตอร์คอลัมน์ หากเป็น 0 แสดงว่าวางทับแนวเดียวกัน",
        example: "$v_1=(1,2), v_2=(3,5)$ มี $\\det = 5 - 6 = -1 \\neq 0$ จึงเป็นอิสระเชิงเส้น",
        proof: "เมื่อ $ad-bc \\neq 0$ คูณ $M \\cdot M^{-1} = I_2$ ดังนั้น $Mx = 0 \\implies x = 0$",
        mistakes: "ใช้ $\\det(A+B) = \\det(A)+\\det(B)$ ซึ่งโดยทั่วไปเป็นเท็จ (จริงเฉพาะ $\\det(AB)=\\det(A)\\det(B)$)",
        exerciseQ: "หาค่า $k$ ที่ทำให้ $(2, k)$ และ $(4, 6)$ ไม่อิสระเชิงเส้น",
        exerciseA: "$\\det = 12 - 4k = 0 \\implies k = 3$",
        summary: "ดีเทอร์มิแนนต์คือตัววัดอัตราการขยายหรือยุบตัวของพื้นที่/ปริมาตรภายใต้การแปลงเชิงเส้น"
      },
      {
        id: "real-analysis", cat: "Real Analysis",
        title: "ความต่อเนื่องและทฤษฎีบทค่าระหว่างกลาง (Continuity & IVT)",
        intro: "การวิเคราะห์เชิงจริงวางรากฐานความต่อเนื่องและอธิบายว่าเหตุใดสมการกำลังสามทุกสมการต้องมีรากจริงอย่างน้อยหนึ่งค่า",
        def: "$f$ ต่อเนื่องที่ $c$ ถ้า $\\forall \\epsilon > 0, \\exists \\delta > 0$ ที่ $|x - c| < \\delta \\implies |f(x) - f(c)| < \\epsilon$",
        principle: "IVT: ถ้า $f$ ต่อเนื่องบน $[a, b]$ และ $f(a)f(b) < 0$ จะมี $c \\in (a, b)$ ที่ $f(c) = 0$",
        formula: "$$f \\in C([a,b]), \\; f(a)f(b) < 0 \\implies \\exists c \\in (a,b) \\text{ ที่ } f(c) = 0$$",
        derivation: "อาศัย Completeness Axiom กำหนด $S = \\{x \\in [a,b] : f(x) \\le 0\\}$ และแสดงว่า $c = \\sup S$ มี $f(c) = 0$",
        example: "$f(p) = p^3 + Ap + B$ ต่อเนื่องและเปลี่ยนเครื่องหมายจาก $-\\infty$ เป็น $+\\infty$ โดย IVT จึงมีรากจริงอย่างน้อย 1 ค่าเสมอ",
        proof: "หาก $f(c) < 0$ หรือ $f(c) > 0$ ความต่อเนื่องจะให้ช่วงรอบ $c$ ที่ขัดกับความเป็นขอบเขตบนน้อยสุดของ $S$",
        mistakes: "ใช้ IVT กับฟังก์ชันที่ไม่ต่อเนื่อง (เช่น $f(x) = 1/x$ บน $[-1,1]$)",
        exerciseQ: "แสดงว่า $x^3 + x - 1 = 0$ มีรากจริงในช่วง $(0, 1)$",
        exerciseA: "$f(0) = -1 < 0, f(1) = 1 > 0$ และ $f$ ต่อเนื่องบน $[0,1]$ โดย IVT จึงมีรากจริงใน $(0,1)$",
        summary: "ความบริบูรณ์ของจำนวนจริงและความต่อเนื่องรับประกันว่าเส้นโค้งไม่ขาดและต้องตัดแกนเมื่อเปลี่ยนเครื่องหมาย"
      },
      {
        id: "abstract-algebra", cat: "Abstract Algebra",
        title: "ริงพหุนามและโครงสร้างพีชคณิต (Groups, Rings & F[x])",
        intro: "พีชคณิตนามธรรมมองพหุนามในฐานะสมาชิกของริง $F[x]$ ซึ่งอธิบายความต่างระหว่างรากจริงและรากเชิงซ้อนอย่างเป็นระบบ",
        def: "ริงสลับที่มีเอกลักษณ์ $(R, +, \\cdot)$ มี $(R,+)$ เป็นอาบีเลียนกรุป การคูณเปลี่ยนหมู่ สลับที่ มี $1$ และแจกแจงได้",
        principle: "เมื่อ $F$ เป็นฟีลด์ ริงพหุนาม $F[x]$ มีขั้นตอนวิธีการหารแบบยุคลิดเช่นเดียวกับ $\\mathbb{Z}$",
        formula: "$$f(x) = q(x)g(x) + r(x), \\qquad r(x) = 0 \\text{ หรือ } \\deg(r) < \\deg(g)$$",
        derivation: "ทุกสัมประสิทธิ์ที่ไม่เป็นศูนย์ในฟีลด์ $F$ มีอินเวอร์สการคูณ จึงกำจัดพจน์ดีกรีสูงสุดได้ทีละขั้น",
        example: "$x^2 + 1$ ลดทอนไม่ได้ใน $\\mathbb{R}[x]$ แต่แยกเป็น $(x-i)(x+i)$ ได้ใน $\\mathbb{C}[x]$",
        proof: "พิสูจน์การมีอยู่ของ $q, r$ ด้วยอุปนัยเชิงคณิตศาสตร์บนดีกรีของ $f(x)$ และความเป็นหนึ่งเดียวจากการเปรียบเทียบดีกรี",
        mistakes: "สมมติว่าทุกริงมีสมบัติ $ab = 0 \\implies a=0$ หรือ $b=0$ (ไม่จริงใน $\\mathbb{Z}_6$ เพราะ $2 \\cdot 3 \\equiv 0$)",
        exerciseQ: "ใน $\\mathbb{Z}_5[x]$ พหุนาม $x^2 + 1$ ลดทอนได้หรือไม่?",
        exerciseA: "ลดทอนได้ เพราะ $2^2+1 \\equiv 0$ และ $3^2+1 \\equiv 0 \\pmod 5$ จึงแยกเป็น $(x-2)(x-3)$",
        summary: "สมบัติการแยกตัวประกอบของพหุนามขึ้นอยู่กับฟีลด์ฐานที่พิจารณา"
      },
      {
        id: "topology", cat: "Topology",
        title: "โฮโมโทปี เซตรูปดาว และสเปซหดได้ (Homotopy, Star-shaped & Contractibility)",
        intro: "ทอพอโลยีศึกษาสมบัติของรูปร่างที่คงอยู่ภายใต้การยืดหดอย่างต่อเนื่อง ซึ่งเป็นแกนหลักของการพิสูจน์ในผลงาน P-02",
        def: "$X$ เป็น Contractible ถ้ามี $x_0 \\in X$ และ $H: X \\times [0,1] \\to X$ ที่ต่อเนื่อง โดย $H(x,0)=x$ และ $H(x,1)=x_0$",
        principle: "ทุก Star-shaped Region ใน $\\mathbb{R}^n$ หดตัวเป็นเส้นตรงเข้าหาจุดศูนย์กลางได้อย่างต่อเนื่อง จึงเป็น Contractible เสมอ",
        formula: "$$H(x, s) = (1 - s)x + s x_0, \\qquad s \\in [0, 1]$$",
        derivation: "นิยามเซตรูปดาวรับประกันว่า $(1-s)x + s x_0 \\in S$ ทุก $s \\in [0,1]$ และสูตรเป็นพหุนามจึงต่อเนื่องทันที",
        example: "ใน P-02 บริเวณ $V = \\{(x,y): f(x,y)<1\\}$ มี $f(tx,ty)=t^2 f(x,y)$ จึงเป็น Star-shaped รอบ $(0,0)$ และ Contractible",
        proof: "$H$ ต่อเนื่อง มีภาพอยู่ใน $S$ ทั้งหมด และ $H(\\cdot,0) = \\mathrm{id}_S, H(\\cdot,1) = c_{x_0}$ ตรงตามนิยาม Contractible ทุกข้อ",
        mistakes: "สับสนระหว่าง Connected กับ Contractible (เช่น วงกลม $S^1$ เป็น Connected แต่ไม่ Contractible)",
        exerciseQ: "เซต $\\mathbb{R}^2 \\setminus \\{(0,0)\\}$ เป็น Star-shaped รอบจุดใด ๆ หรือไม่?",
        exerciseA: "ไม่เป็น เพราะสำหรับจุดศูนย์กลาง $x_0 \\neq (0,0)$ ใด ๆ เส้นเชื่อม $x_0$ กับ $-x_0$ จะผ่าน $(0,0)$",
        summary: "สมบัติ Homogeneity ช่วยแปลงปัญหาทอพอโลยีให้กลายเป็นการหดตัวเชิงเส้นตรงที่ตรวจสอบได้ง่าย"
      }
    ];

    const params = new URLSearchParams(window.location.search);
    let activeId = params.get("topic") || LESSONS[0].id;
    if (!LESSONS.some(function (l) { return l.id === activeId; })) activeId = LESSONS[0].id;

    function renderSidebar() {
      navList.innerHTML = LESSONS.map(function (l, idx) {
        const cls = l.id === activeId ? " is-active" : "";
        return (
          '<button type="button" class="lesson-nav-btn' + cls + '" data-lesson-id="' + l.id + '">' +
            '<span><span class="num" style="opacity:0.65; margin-right:6px;">' + String(idx + 1).padStart(2, "0") + '</span>' + l.cat + '</span>' +
            '<span>&rsaquo;</span>' +
          '</button>'
        );
      }).join("");
    }

    function renderLesson(id) {
      const lesson = LESSONS.find(function (l) { return l.id === id; }) || LESSONS[0];
      activeId = lesson.id;
      renderSidebar();
      contentEl.innerHTML =
        '<div style="display:flex; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.7rem;">' +
          '<span class="badge badge--gold en">' + lesson.cat + '</span>' +
          '<span class="badge badge--green en">Established Mathematics</span>' +
        '</div>' +
        '<h2 style="font-size:1.42rem; margin:0 0 1rem;">' + lesson.title + '</h2>' +
        '<div class="lesson-step-card"><div class="lesson-step-label">1. บทนำ (Introduction)</div><p style="margin:0;">' + lesson.intro + '</p></div>' +
        '<div class="lesson-step-card"><div class="lesson-step-label">2. นิยาม (Definition)</div><p style="margin:0;">' + lesson.def + '</p></div>' +
        '<div class="lesson-step-card"><div class="lesson-step-label">3. หลักการ (Core Principle)</div><p style="margin:0;">' + lesson.principle + '</p></div>' +
        '<div class="math-box math-box--gold"><div class="lesson-step-label">4. สูตรที่เกี่ยวข้อง (Key Formula)</div><div>' + lesson.formula + '</div></div>' +
        '<div class="lesson-step-card"><div class="lesson-step-label">5. ที่มาของสูตร (Derivation)</div><p style="margin:0;">' + lesson.derivation + '</p></div>' +
        '<div class="lesson-step-card"><div class="lesson-step-label">6. ตัวอย่างพร้อมวิธีทำ (Worked Example)</div><p style="margin:0;">' + lesson.example + '</p></div>' +
        '<div class="math-box"><div class="lesson-step-label">7. การพิสูจน์ (Proof Outline)</div><p style="margin:0;">' + lesson.proof + '</p></div>' +
        '<div class="math-box math-box--pink"><div class="lesson-step-label" style="color:var(--pink);">8. ข้อผิดพลาดที่พบบ่อย (Common Mistakes)</div><p style="margin:0;">' + lesson.mistakes + '</p></div>' +
        '<div class="lesson-step-card">' +
          '<div class="lesson-step-label">9. แบบฝึกหัด (Practice Exercise)</div>' +
          '<p style="margin:0;">' + lesson.exerciseQ + '</p>' +
          '<details class="expandable"><summary>คลิกเพื่อดูเฉลยและวิธีคิด</summary><p style="margin:0.5rem 0 0;">' + lesson.exerciseA + '</p></details>' +
        '</div>' +
        '<div class="math-box math-box--green" style="margin-bottom:0;"><div class="lesson-step-label" style="color:var(--green);">10. สรุปความเข้าใจ (Summary)</div><p style="margin:0;">' + lesson.summary + '</p></div>';
      renderMath(contentEl);
    }

    navList.addEventListener("click", function (evt) {
      const btn = evt.target.closest("[data-lesson-id]");
      if (btn) renderLesson(btn.getAttribute("data-lesson-id"));
    });
    renderLesson(activeId);

    // Dictionary Section inside learn.html
    const dictGrid = document.getElementById("dictionaryGrid");
    const dictSearch = document.getElementById("dictSearch");
    if (dictGrid && dictSearch) {
      const DICTIONARY = [
        { term: "Polynomial", th: "พหุนาม", desc: "ผลรวมจำกัดของพจน์รูปค่าคงที่คูณตัวแปรยกกำลังจำนวนเต็มไม่ติดลบ", eq: "$$P(x) = a_n x^n + \\dots + a_1 x + a_0$$" },
        { term: "Discriminant", th: "ดิสคริมิแนนต์", desc: "ฟังก์ชันของสัมประสิทธิ์พหุนามที่ใช้จำแนกจำนวนรากจริงและรากซ้ำ", eq: "$$\\Delta_{\\text{cubic}} = -4A^3 - 27B^2$$" },
        { term: "Homogeneous Polynomial", th: "พหุนามเอกพันธุ์", desc: "พหุนามที่ทุกพจน์มีผลรวมเลขชี้กำลังเท่ากันคือ $k$ ทำให้ $F(\\lambda v) = \\lambda^k F(v)$", eq: "$$B(a,m) = a(a^2 - 3m^2)$$" },
        { term: "Projective Plane", th: "ระนาบโปรเจกทีฟจริง ($\\mathbb{R}P^2$)", desc: "ปริภูมิของเส้นตรงผ่านจุดกำเนิดใน $\\mathbb{R}^3$", eq: "$$\\mathbb{R}P^2 = (\\mathbb{R}^3 \\setminus \\{0\\}) / \\sim$$" },
        { term: "Real Root", th: "รากจริง", desc: "ค่าจำนวนจริง $r \\in \\mathbb{R}$ ที่แทนลงในพหุนามแล้วเท่ากับศูนย์", eq: "$$P(r) = 0, \\quad r \\in \\mathbb{R}$$" },
        { term: "Multiplicity", th: "ภาวะซ้ำของราก", desc: "จำนวนเต็มบวก $k$ สูงสุดที่ $(x-r)^k$ หารพหุนามลงตัว", eq: "$$P(x) = (x - r)^k Q(x), \\; Q(r) \\neq 0$$" },
        { term: "Contractible Space", th: "ปริภูมิหดตัวได้", desc: "ปริภูมิเชิงทอพอโลยีที่หดตัวเข้าสู่จุดเดียวได้อย่างต่อเนื่องภายในตัวมันเอง", eq: "$$\\mathrm{id}_X \\simeq c_{x_0}$$" },
        { term: "Star-shaped Region", th: "บริเวณรูปดาว", desc: "เซตที่มีจุดศูนย์กลาง $x_0$ ซึ่งส่วนของเส้นตรงจาก $x_0$ ไปทุกจุดอยู่ในเซตทั้งหมด", eq: "$$\\forall x \\in S, \\forall t \\in [0,1], \\; (1-t)x_0 + tx \\in S$$" },
        { term: "Homotopy", th: "โฮโมโทปี", desc: "การเปลี่ยนรูปอย่างต่อเนื่องระหว่างฟังก์ชันต่อเนื่องสองฟังก์ชันผ่าน $s \\in [0,1]$", eq: "$$H: X \\times [0,1] \\to Y$$" },
        { term: "Affine Coordinates", th: "พิกัดแอฟฟีน", desc: "พิกัดที่ได้จากการตรึงพิกัดเอกพันธุ์ที่ไม่เป็นศูนย์ตัวหนึ่งให้เท่ากับ $1$", eq: "$$x = \\frac{a}{c}, \\quad y = \\frac{m}{c} \\quad (c \\neq 0)$$" }
      ];

      function renderDict() {
        const q = (dictSearch.value || "").trim().toLowerCase();
        const items = DICTIONARY.filter(function (d) {
          return !q || (d.term + " " + d.th + " " + d.desc).toLowerCase().indexOf(q) !== -1;
        });
        if (!items.length) {
          dictGrid.innerHTML = '<div class="subcard" style="color:var(--text-muted);">ไม่พบคำศัพท์ที่ค้นหา</div>';
          return;
        }
        dictGrid.innerHTML = items.map(function (d) {
          return (
            '<article class="subcard">' +
              '<div style="display:flex; justify-content:space-between; align-items:baseline; gap:0.5rem; flex-wrap:wrap;">' +
                '<h3 class="en" style="font-size:1.1rem; margin:0; color:var(--gold-bright);">' + d.term + '</h3>' +
                '<span style="font-size:0.86rem; color:var(--purple);">' + d.th + '</span>' +
              '</div>' +
              '<p style="font-size:0.92rem; color:var(--text-muted); margin:0.5rem 0 0.7rem;">' + d.desc + '</p>' +
              '<div class="math-box" style="margin:0;">' + d.eq + '</div>' +
            '</article>'
          );
        }).join("");
        renderMath(dictGrid);
      }
      dictSearch.addEventListener("input", renderDict);
      renderDict();
    }
  }

  /* =========================================================
     5. PAGE MODULE: P-02 & RESEARCH ARCHIVE (p-02.html)
  ========================================================= */
  function initP2Page() {
    const researchList = document.getElementById("researchList");
    const researchSearch = document.getElementById("researchSearch");
    const researchFilter = document.getElementById("researchStatusFilter");
    if (researchList && researchSearch && researchFilter) {
      const WORKS = [
        {
          id: "P-02",
          title: "Real Root Classification and Contractibility of a Cubic Discriminant Region in the Real Projective Plane",
          creator: "ป๋อ จิรายุ คุ้มสุวรรณวงค์",
          status: "Under Review",
          updated: "2026-12-10",
          tags: ["Cubic Discriminant", "Real Roots", "RP²", "Contractibility", "Homotopy"],
          summary: "จำแนกจำนวนรากจริงของสมการกำลังสามพารามิเตอร์ (a,m,c) ≠ (0,0,0) ด้วย Discriminant Δ = -4A³ - 27B² และพิสูจน์ว่าบริเวณสามรากจริง R₃ ⊂ RP² เป็น Contractible"
        }
      ];

      function renderArchive() {
        const q = (researchSearch.value || "").trim().toLowerCase();
        const st = researchFilter.value;
        const list = WORKS.filter(function (w) {
          const hay = (w.id + " " + w.title + " " + w.summary + " " + w.tags.join(" ")).toLowerCase();
          return (st === "all" || w.status === st) && (!q || hay.indexOf(q) !== -1);
        });
        if (!list.length) {
          researchList.innerHTML = '<div class="subcard" style="color:var(--text-muted);">ไม่พบผลงานที่ตรงกับเงื่อนไขการค้นหา</div>';
          return;
        }
        researchList.innerHTML = list.map(function (w) {
          return (
            '<div class="subcard">' +
              '<div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:0.5rem; margin-bottom:0.5rem;">' +
                '<div style="display:flex; gap:0.45rem; flex-wrap:wrap;">' +
                  '<span class="badge badge--gold en">' + w.id + '</span>' +
                  '<span class="badge badge--purple en">' + w.status + '</span>' +
                '</div>' +
                '<span class="num" style="font-size:0.84rem; color:var(--text-muted);">Updated: ' + w.updated + '</span>' +
              '</div>' +
              '<div class="en" style="font-weight:700; margin-bottom:0.3rem;">' + w.title + '</div>' +
              '<div style="font-size:0.88rem; color:var(--gold); margin-bottom:0.45rem;">ผู้สร้าง: ' + w.creator + '</div>' +
              '<p style="margin:0 0 0.7rem; font-size:0.92rem; color:var(--text-muted);">' + w.summary + '</p>' +
              '<a href="#p2-problem-block" class="btn btn--gold btn--sm">ข้ามไปยังบทพิสูจน์ P-02 ด้านล่าง &darr;</a>' +
            '</div>'
          );
        }).join("");
      }
      researchSearch.addEventListener("input", renderArchive);
      researchFilter.addEventListener("change", renderArchive);
      renderArchive();
    }

    const canvas = document.getElementById("p2Canvas");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const state = { x: 0.28, y: 0.22, s: 0, dragging: false, animating: false, rafId: null };
    const LIMIT = 1.25;
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function draw() {
      const cssSize = canvas.clientWidth || 340;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxSize = Math.round(cssSize * dpr);
      if (canvas.width !== pxSize || canvas.height !== pxSize) {
        canvas.width = pxSize; canvas.height = pxSize;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const size = cssSize, half = size / 2, scale = half / LIMIT;
      function toPx(wx, wy) { return { x: half + wx * scale, y: half - wy * scale }; }

      ctx.fillStyle = "#060914"; ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = "rgba(166, 178, 206, 0.16)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, half); ctx.lineTo(size, half); ctx.moveTo(half, 0); ctx.lineTo(half, size); ctx.stroke();

      ctx.strokeStyle = "rgba(139, 124, 255, 0.3)"; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(half, half, scale, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      for (let i = 0; i <= 360; i++) {
        const th = (i / 360) * Math.PI * 2;
        const c3 = Math.abs(Math.cos(3 * th));
        const r = 1 / Math.sqrt(1 + 3 * Math.cbrt((c3 * c3) / 4));
        const pt = toPx(r * Math.cos(th), r * Math.sin(th));
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(61, 220, 132, 0.15)"; ctx.fill();
      ctx.strokeStyle = "#3DDC84"; ctx.lineWidth = 2; ctx.stroke();

      const cusps = [Math.PI/6, Math.PI/2, 5*Math.PI/6, 7*Math.PI/6, 3*Math.PI/2, 11*Math.PI/6];
      ctx.fillStyle = "#E8B64C";
      cusps.forEach(function (ang) {
        const pt = toPx(Math.cos(ang), Math.sin(ang));
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
      });

      ctx.fillStyle = "#F5F6FA"; ctx.beginPath(); ctx.arc(half, half, 3, 0, Math.PI * 2); ctx.fill();

      const basePt = toPx(state.x, state.y);
      const hx = (1 - state.s) * state.x, hy = (1 - state.s) * state.y;
      const hPt = toPx(hx, hy);

      ctx.strokeStyle = "rgba(139, 124, 255, 0.75)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(half, half); ctx.lineTo(basePt.x, basePt.y); ctx.stroke();

      ctx.fillStyle = computeF(state.x, state.y) < 1 ? "#3DDC84" : "#FF5C8A";
      ctx.beginPath(); ctx.arc(basePt.x, basePt.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#080D19"; ctx.lineWidth = 2; ctx.stroke();

      if (state.s > 0.005) {
        ctx.fillStyle = "#8B7CFF"; ctx.beginPath(); ctx.arc(hPt.x, hPt.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#F5F6FA"; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.restore();

      const A = hx * hx + hy * hy - 1;
      const B = hx * (hx * hx - 3 * hy * hy);
      const res = solveDepressedCubic(A, B);
      document.getElementById("p2ValXY").textContent = "(" + hx.toFixed(2) + ", " + hy.toFixed(2) + ")";
      document.getElementById("p2ValF").textContent = computeF(hx, hy).toFixed(3);
      document.getElementById("p2ValDelta").textContent = (res.delta >= 0 ? "+" : "") + res.delta.toFixed(3);
      document.getElementById("p2ValRoots").textContent = res.roots.map(function (r) { return r.toFixed(2); }).join(", ");
      document.getElementById("p2ValS").textContent = state.s.toFixed(2);

      const badge = document.getElementById("p2StatusBadge");
      badge.className = "badge";
      if (res.type === "three") { badge.classList.add("badge--green"); badge.textContent = "ภายใน V: รากจริง 3 ค่า (Δ > 0)"; }
      else if (res.type === "double" || res.type === "triple") { badge.classList.add("badge--gold"); badge.textContent = "บนขอบเขต: Δ = 0"; }
      else { badge.classList.add("badge--pink"); badge.textContent = "ภายนอก V: รากจริง 1 ค่า (Δ < 0)"; }
    }

    function onPtr(e) {
      const rect = canvas.getBoundingClientRect();
      const half = rect.width / 2, scale = half / LIMIT;
      state.x = Math.max(-LIMIT, Math.min(LIMIT, (e.clientX - rect.left - half) / scale));
      state.y = Math.max(-LIMIT, Math.min(LIMIT, (half - (e.clientY - rect.top)) / scale));
      draw();
    }
    canvas.addEventListener("pointerdown", function (e) { state.dragging = true; canvas.setPointerCapture(e.pointerId); onPtr(e); });
    canvas.addEventListener("pointermove", function (e) { if (state.dragging) onPtr(e); });
    canvas.addEventListener("pointerup", function (e) { state.dragging = false; if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); });

    const slider = document.getElementById("p2HomotopySlider");
    const animBtn = document.getElementById("p2AnimateBtn");
    const resetBtn = document.getElementById("p2ResetBtn");

    function stopAnim() {
      state.animating = false;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      state.rafId = null;
      animBtn.textContent = "จำลองการหดตัว";
    }
    slider.addEventListener("input", function () { state.s = parseFloat(slider.value) || 0; draw(); });
    animBtn.addEventListener("click", function () {
      if (state.animating) { stopAnim(); return; }
      if (reducedMotion) { state.s = state.s < 0.5 ? 1 : 0; slider.value = String(state.s); draw(); return; }
      state.animating = true; animBtn.textContent = "หยุดจำลอง";
      let start = null;
      function tick(ts) {
        if (!state.animating) return;
        if (!start) start = ts;
        const t = Math.min(1, (ts - start) / 2200);
        state.s = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        slider.value = state.s.toFixed(2);
        draw();
        if (t < 1) state.rafId = requestAnimationFrame(tick); else stopAnim();
      }
      state.rafId = requestAnimationFrame(tick);
    });
    resetBtn.addEventListener("click", function () { stopAnim(); state.x = 0.28; state.y = 0.22; state.s = 0; slider.value = "0"; draw(); });

    document.getElementById("copyP2ProblemBtn").addEventListener("click", function () {
      copyText(document.getElementById("p2-problem-block").innerText, "คัดลอกโจทย์ P-02 เรียบร้อยแล้ว");
    });
    document.getElementById("copyP2FullBtn").addEventListener("click", function () {
      copyText(
        document.getElementById("p2-problem-block").innerText + "\n\n" +
        document.getElementById("p2-solution-block").innerText +
        "\n\nCreated & Developed by ป๋อ จิรายุ คุ้มสุวรรณวงค์ (POR JIRAYU — MATHEMATICAL PRINCIPLES)",
        "คัดลอกบทพิสูจน์ P-02 ทั้งหมดเรียบร้อยแล้ว"
      );
    });
    document.getElementById("copyP2CitationBtn").addEventListener("click", function () {
      copyText(
        "ป๋อ จิรายุ คุ้มสุวรรณวงค์ (2026). P-02 — Real Root Classification and Contractibility of a Cubic Discriminant Region in the Real Projective Plane. POR JIRAYU — MATHEMATICAL PRINCIPLES. https://jiloo271.github.io/P2/p-02.html",
        "คัดลอกคำอ้างอิงเรียบร้อยแล้ว"
      );
    });

    window.addEventListener("resize", function () { requestAnimationFrame(draw); });
    draw();
  }

  /* =========================================================
     6. PAGE MODULE: PROOF LABORATORY (lab.html)
  ========================================================= */
  function initLabPage() {
    const tabs = document.querySelectorAll("[data-lab-tab]");
    if (!tabs.length) return;

    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        const tab = btn.getAttribute("data-lab-tab");
        tabs.forEach(function (b) {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".lab-panel").forEach(function (p) {
          p.classList.toggle("is-active", p.id === "lab-" + tab);
        });
        if (tab === "visualizer") requestAnimationFrame(drawPoly);
      });
    });

    function runSolver() {
      const c3 = parseFloat(document.getElementById("eqC3").value) || 0;
      const c2 = parseFloat(document.getElementById("eqC2").value) || 0;
      const c1 = parseFloat(document.getElementById("eqC1").value) || 0;
      const c0 = parseFloat(document.getElementById("eqC0").value) || 0;
      document.getElementById("vizC3").value = c3;
      document.getElementById("vizC2").value = c2;
      document.getElementById("vizC1").value = c1;
      document.getElementById("vizC0").value = c0;

      const out = solveGeneralPolynomial(c3, c2, c1, c0);
      document.getElementById("solverOutput").innerHTML =
        '<div class="subcard">' +
          '<h3 style="color:var(--gold); margin-bottom:0.6rem;">โครงสร้างและการจำแนกราก</h3>' +
          '<div class="metric-row"><span style="color:var(--text-muted);">สมการ</span><span class="num">' + out.eqStr + '</span></div>' +
          '<div class="metric-row"><span style="color:var(--text-muted);">ดีกรี</span><span class="num">' + out.degree + '</span></div>' +
          '<div class="metric-row"><span style="color:var(--text-muted);">ความสมมาตร</span><span>' + out.symmetry + '</span></div>' +
          '<div class="metric-row"><span style="color:var(--text-muted);">Discriminant</span><span class="num">' + (out.disc === null ? "N/A" : out.disc.toFixed(4)) + '</span></div>' +
          '<div style="margin-top:0.75rem;"><span class="badge badge--green">' + out.classification + '</span></div>' +
        '</div>' +
        '<div class="subcard">' +
          '<h3 style="color:var(--gold); margin-bottom:0.6rem;">ขั้นตอนการแก้สมการ</h3>' +
          '<ol style="margin:0; padding-left:1.2rem; font-size:0.92rem;">' +
            out.steps.map(function (s) { return '<li style="margin-bottom:0.35rem;">' + s + '</li>'; }).join("") +
          '</ol>' +
        '</div>';
    }

    document.getElementById("runSolverBtn").addEventListener("click", runSolver);
    document.querySelectorAll("[data-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const v = btn.getAttribute("data-preset").split(",");
        document.getElementById("eqC3").value = v[0];
        document.getElementById("eqC2").value = v[1];
        document.getElementById("eqC1").value = v[2];
        document.getElementById("eqC0").value = v[3];
        runSolver();
      });
    });

    const polyCanvas = document.getElementById("polyCanvas");
    const polyCtx = polyCanvas.getContext("2d");

    function drawPoly() {
      const c3 = parseFloat(document.getElementById("vizC3").value) || 0;
      const c2 = parseFloat(document.getElementById("vizC2").value) || 0;
      const c1 = parseFloat(document.getElementById("vizC1").value) || 0;
      const c0 = parseFloat(document.getElementById("vizC0").value) || 0;
      const xMax = parseFloat(document.getElementById("vizRange").value) || 5;
      const yMax = xMax * 1.4;
      const w = polyCanvas.clientWidth || 640;
      const h = Math.round(w * 0.625);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      polyCanvas.width = Math.round(w * dpr); polyCanvas.height = Math.round(h * dpr);

      polyCtx.save(); polyCtx.scale(dpr, dpr);
      polyCtx.fillStyle = "#060914"; polyCtx.fillRect(0, 0, w, h);
      function toPx(x, y) { return { px: (w/2) + (x/xMax)*(w/2), py: (h/2) - (y/yMax)*(h/2) }; }

      polyCtx.strokeStyle = "rgba(139, 124, 255, 0.1)"; polyCtx.lineWidth = 1;
      for (let gx = Math.ceil(-xMax); gx <= Math.floor(xMax); gx++) {
        const p = toPx(gx, 0); polyCtx.beginPath(); polyCtx.moveTo(p.px, 0); polyCtx.lineTo(p.px, h); polyCtx.stroke();
      }
      for (let gy = Math.ceil(-yMax); gy <= Math.floor(yMax); gy++) {
        const p = toPx(0, gy); polyCtx.beginPath(); polyCtx.moveTo(0, p.py); polyCtx.lineTo(w, p.py); polyCtx.stroke();
      }
      polyCtx.strokeStyle = "rgba(245, 246, 250, 0.32)"; polyCtx.lineWidth = 1.4;
      polyCtx.beginPath(); polyCtx.moveTo(0, h/2); polyCtx.lineTo(w, h/2); polyCtx.moveTo(w/2, 0); polyCtx.lineTo(w/2, h); polyCtx.stroke();

      polyCtx.strokeStyle = "#8B7CFF"; polyCtx.lineWidth = 2.4; polyCtx.beginPath();
      let started = false;
      for (let i = 0; i <= 400; i++) {
        const x = -xMax + (i / 400) * (2 * xMax);
        const y = ((c3 * x + c2) * x + c1) * x + c0;
        if (Math.abs(y) > yMax * 4) { started = false; continue; }
        const pt = toPx(x, y);
        if (!started) { polyCtx.moveTo(pt.px, pt.py); started = true; } else polyCtx.lineTo(pt.px, pt.py);
      }
      polyCtx.stroke();

      const solved = solveGeneralPolynomial(c3, c2, c1, c0);
      polyCtx.fillStyle = "#3DDC84";
      solved.roots.forEach(function (r) {
        if (Math.abs(r) <= xMax) { const pt = toPx(r, 0); polyCtx.beginPath(); polyCtx.arc(pt.px, pt.py, 5.5, 0, Math.PI * 2); polyCtx.fill(); }
      });

      const crit = solveGeneralPolynomial(0, 3 * c3, 2 * c2, c1);
      polyCtx.fillStyle = "#E8B64C";
      crit.roots.forEach(function (cx) {
        const cy = ((c3 * cx + c2) * cx + c1) * cx + c0;
        if (Math.abs(cx) <= xMax && Math.abs(cy) <= yMax) {
          const pt = toPx(cx, cy); polyCtx.beginPath(); polyCtx.arc(pt.px, pt.py, 5, 0, Math.PI * 2); polyCtx.fill();
        }
      });
      polyCtx.restore();

      document.getElementById("vizSummary").textContent =
        "y = " + formatPolyStr(c3, c2, c1, c0).replace(" = 0", "") +
        " | รากจริง (จุดเขียว): " + (solved.roots.length ? solved.roots.map(function (r) { return r.toFixed(3); }).join(", ") : "ไม่มี") +
        " | จุดวิกฤต (จุดทอง): " + (crit.roots.length ? crit.roots.map(function (r) { return r.toFixed(3); }).join(", ") : "ไม่มี");
    }
    ["vizC3", "vizC2", "vizC1", "vizC0", "vizRange"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", drawPoly);
    });

    const discMode = document.getElementById("discMode");
    const discInputs = document.getElementById("discInputs");
    const discResult = document.getElementById("discResult");

    function renderDiscInputs() {
      const m = discMode.value;
      if (m === "p02") {
        discInputs.innerHTML =
          '<div class="field"><label for="dA">a</label><input type="number" step="any" id="dA" class="input num" value="0.3" /></div>' +
          '<div class="field"><label for="dM">m</label><input type="number" step="any" id="dM" class="input num" value="0.2" /></div>' +
          '<div class="field"><label for="dC">c</label><input type="number" step="any" id="dC" class="input num" value="1" /></div>';
      } else if (m === "cubic") {
        discInputs.innerHTML =
          '<div class="field"><label for="dA">a (x³)</label><input type="number" step="any" id="dA" class="input num" value="1" /></div>' +
          '<div class="field"><label for="dB">b (x²)</label><input type="number" step="any" id="dB" class="input num" value="0" /></div>' +
          '<div class="field"><label for="dC">c (x)</label><input type="number" step="any" id="dC" class="input num" value="-3" /></div>' +
          '<div class="field"><label for="dD">d</label><input type="number" step="any" id="dD" class="input num" value="1" /></div>';
      } else {
        discInputs.innerHTML =
          '<div class="field"><label for="dA">a (x²)</label><input type="number" step="any" id="dA" class="input num" value="1" /></div>' +
          '<div class="field"><label for="dB">b (x)</label><input type="number" step="any" id="dB" class="input num" value="-5" /></div>' +
          '<div class="field"><label for="dC">c</label><input type="number" step="any" id="dC" class="input num" value="6" /></div>';
      }
    }

    function calcDisc() {
      const m = discMode.value, eps = 1e-9;
      if (m === "p02") {
        const a = parseFloat(document.getElementById("dA").value) || 0;
        const mm = parseFloat(document.getElementById("dM").value) || 0;
        const c = parseFloat(document.getElementById("dC").value) || 0;
        if (Math.abs(a) < eps && Math.abs(mm) < eps && Math.abs(c) < eps) {
          discResult.innerHTML = '<div class="math-box math-box--pink">เงื่อนไข P-02 กำหนด (a, m, c) ≠ (0, 0, 0)</div>'; return;
        }
        const A = a*a + mm*mm - c*c, B = a*(a*a - 3*mm*mm), d = -4*A*A*A - 27*B*B;
        const msg = (Math.abs(A) < eps && Math.abs(B) < eps) ? "รากจริง 1 ค่า (รากสามซ้ำ p = 0)"
          : d > eps ? "รากจริงแตกต่างกัน 3 ค่า (ภายใน R₃)" : Math.abs(d) <= eps ? "รากจริงแตกต่างกัน 2 ค่า (Δ = 0)" : "รากจริง 1 ค่า (ภายนอก R₃)";
        discResult.innerHTML = '<div class="math-box math-box--gold"><div class="num">A = ' + A.toFixed(4) + ', B = ' + B.toFixed(4) + '</div><div class="num" style="font-size:1.15rem; font-weight:700; color:var(--gold-bright);">Δ = ' + d.toFixed(5) + '</div><div>ผลจำแนก: <strong>' + msg + '</strong></div></div>';
      } else if (m === "cubic") {
        const a = parseFloat(document.getElementById("dA").value) || 0, b = parseFloat(document.getElementById("dB").value) || 0;
        const c = parseFloat(document.getElementById("dC").value) || 0, dd = parseFloat(document.getElementById("dD").value) || 0;
        if (Math.abs(a) < eps) { discResult.innerHTML = '<div class="math-box math-box--pink">a ต้องไม่เท่ากับ 0</div>'; return; }
        const d = 18*a*b*c*dd - 4*b*b*b*dd + b*b*c*c - 4*a*c*c*c - 27*a*a*dd*dd;
        const msg = d > eps ? "มีรากจริงแตกต่างกัน 3 ค่า" : Math.abs(d) <= eps ? "มีรากซ้ำอย่างน้อยหนึ่งคู่" : "มีรากจริง 1 ค่า และรากเชิงซ้อน 2 ค่า";
        discResult.innerHTML = '<div class="math-box math-box--gold"><div class="num" style="font-size:1.15rem; font-weight:700; color:var(--gold-bright);">Δ = ' + d.toFixed(5) + '</div><div>ผลจำแนก: <strong>' + msg + '</strong></div></div>';
      } else {
        const a = parseFloat(document.getElementById("dA").value) || 0, b = parseFloat(document.getElementById("dB").value) || 0, c = parseFloat(document.getElementById("dC").value) || 0;
        if (Math.abs(a) < eps) { discResult.innerHTML = '<div class="math-box math-box--pink">a ต้องไม่เท่ากับ 0</div>'; return; }
        const d = b*b - 4*a*c;
        const msg = d > eps ? "มีรากจริงแตกต่างกัน 2 ค่า" : Math.abs(d) <= eps ? "มีรากจริงซ้ำ 1 ค่า" : "ไม่มีรากจริง";
        discResult.innerHTML = '<div class="math-box math-box--gold"><div class="num" style="font-size:1.15rem; font-weight:700; color:var(--gold-bright);">Δ = ' + d.toFixed(5) + '</div><div>ผลจำแนก: <strong>' + msg + '</strong></div></div>';
      }
    }
    discMode.addEventListener("change", function () { renderDiscInputs(); calcDisc(); });
    document.getElementById("calcDiscBtn").addEventListener("click", calcDisc);

    const ITEMS = [
      "ระบุโดเมนและเงื่อนไขตัวแปรทั้งหมดชัดเจน (เช่น ℝ, ≠ 0)",
      "ตรวจสอบกรณีขอบเขต (Boundary / Degenerate Cases)",
      "ทุกขั้นตอนอ้างอิงนิยามหรือทฤษฎีบทที่ตรวจเงื่อนไขครบแล้ว",
      "ค้นหาตัวอย่างโต้แย้ง (Counterexample) แล้วไม่พบข้อขัดแย้ง",
      "แยกส่วนที่พิสูจน์แล้วออกจากสมมติฐานและข้อจำกัดอย่างชัดเจน"
    ];
    const chkBox = document.getElementById("proofChecklist");
    chkBox.innerHTML = ITEMS.map(function (t) {
      return '<label style="display:flex; align-items:flex-start; gap:0.55rem; cursor:pointer; font-size:0.9rem;"><input type="checkbox" class="proof-chk" style="margin-top:0.35rem; accent-color:var(--green); width:18px; height:18px;" /><span>' + t + '</span></label>';
    }).join("");

    function updateScore() {
      const all = document.querySelectorAll(".proof-chk");
      let ok = 0; all.forEach(function (c) { if (c.checked) ok++; });
      const pct = Math.round((ok / all.length) * 100);
      document.getElementById("proofScoreBox").innerHTML =
        '<div class="num" style="font-weight:700; color:var(--gold-bright);">ความครบถ้วนตามเช็กลิสต์: ' + ok + ' / ' + all.length + ' (' + pct + '%)</div>' +
        '<div style="font-size:0.86rem; color:var(--text-muted); margin-top:0.2rem;">' +
        (ok === all.length ? "ผ่านเกณฑ์โครงสร้างเบื้องต้นครบทุกข้อ (ควรทบทวนซ้ำก่อนสรุปผล)" : "ยังมีรายการที่ควรตรวจสอบเพิ่มเติม") + '</div>';
    }
    chkBox.addEventListener("change", updateScore);
    updateScore();

    function isPrime(n) {
      if (n < 2) return false;
      for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
      return true;
    }
    document.getElementById("runCounterexampleBtn").addEventListener("click", function () {
      const claim = document.getElementById("claimSelect").value;
      const out = document.getElementById("counterexampleResult");
      if (claim === "prime_euler") {
        for (let n = 0; n <= 100; n++) {
          const val = n * n + n + 41;
          if (!isPrime(val)) {
            out.innerHTML = '<div class="math-box math-box--pink"><strong>พบตัวอย่างโต้แย้ง!</strong> ที่ n = ' + n + ' ได้ ' + val + ' = 41 × ' + (val / 41) + ' ไม่ใช่จำนวนเฉพาะ</div>'; return;
          }
        }
      } else if (claim === "square_gt") {
        out.innerHTML = '<div class="math-box math-box--pink"><strong>พบตัวอย่างโต้แย้ง!</strong> ที่ x = 0.5 ได้ x² = 0.25 &lt; 0.5</div>';
      } else if (claim === "cubic_c_zero") {
        let maxD = -Infinity;
        for (let a = -3; a <= 3; a += 0.5) for (let m = -3; m <= 3; m += 0.5) {
          if (a === 0 && m === 0) continue;
          const A = a*a + m*m, B = a*(a*a - 3*m*m), d = -4*A*A*A - 27*B*B;
          if (d > maxD) maxD = d;
        }
        out.innerHTML = '<div class="math-box math-box--green"><strong>ไม่พบตัวอย่างโต้แย้ง</strong> (Δ สูงสุดที่สุ่ม = ' + maxD.toFixed(4) + ' &lt; 0) และสอดคล้องบทพิสูจน์พีชคณิตใน P-02</div>';
      } else {
        let minV = Infinity;
        for (let x = 0.05; x <= 20; x += 0.05) { const v = x + 1/x; if (v < minV) minV = v; }
        out.innerHTML = '<div class="math-box math-box--green"><strong>ไม่พบตัวอย่างโต้แย้ง</strong> (ต่ำสุด = ' + minV.toFixed(4) + ' ที่ x = 1) ยืนยันด้วย (x-1)²/x ≥ 0</div>';
      }
    });

    const KEY = "por_jirayu_math_notes_v1";
    function loadNotes() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : []; } catch (e) { return []; } }
    function saveNotes(arr) { try { localStorage.setItem(KEY, JSON.stringify(arr)); return true; } catch (e) { return false; } }
    function esc(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

    function renderNotes() {
      const notes = loadNotes();
      document.getElementById("noteCount").textContent = String(notes.length);
      const list = document.getElementById("notesList");
      if (!notes.length) {
        list.innerHTML = '<div style="color:var(--text-muted); font-size:0.9rem;">ยังไม่มีบันทึก ลองเพิ่มสมการหรือร่างบทพิสูจน์ด้านซ้าย</div>';
        return;
      }
      list.innerHTML = notes.map(function (n) {
        return '<div class="note-item"><div class="note-item-head"><strong>' + esc(n.title) + '</strong><button type="button" class="btn btn--sm" data-del-note="' + n.id + '">ลบ</button></div><div style="display:flex; gap:0.4rem; margin-bottom:0.4rem;"><span class="badge badge--purple en">' + esc(n.type) + '</span><span class="badge badge--gold en">' + esc(n.status) + '</span></div><p style="margin:0; font-size:0.9rem; color:var(--text-muted); white-space:pre-wrap;">' + esc(n.body) + '</p></div>';
      }).join("");
    }

    document.getElementById("saveNoteBtn").addEventListener("click", function () {
      const title = (document.getElementById("noteTitle").value || "").trim();
      const body = (document.getElementById("noteBody").value || "").trim();
      if (!title || !body) { showToast("กรุณากรอกทั้งหัวข้อและเนื้อหา", true); return; }
      const arr = loadNotes();
      arr.unshift({ id: String(Date.now()), title: title, body: body, type: document.getElementById("noteType").value, status: document.getElementById("noteStatus").value });
      if (saveNotes(arr)) {
        document.getElementById("noteTitle").value = ""; document.getElementById("noteBody").value = "";
        renderNotes(); showToast("บันทึกโน้ตเรียบร้อยแล้ว");
      } else showToast("ไม่สามารถเข้าถึง localStorage ได้ในโหมดนี้", true);
    });

    document.getElementById("notesList").addEventListener("click", function (e) {
      const btn = e.target.closest("[data-del-note]");
      if (!btn) return;
      saveNotes(loadNotes().filter(function (n) { return n.id !== btn.getAttribute("data-del-note"); }));
      renderNotes(); showToast("ลบบันทึกแล้ว");
    });

    document.getElementById("exportNotesBtn").addEventListener("click", function () {
      const arr = loadNotes();
      if (!arr.length) { showToast("ยังไม่มีบันทึกสำหรับส่งออก", true); return; }
      const md = "# POR JIRAYU — Mathematical Notebook\n\n" + arr.map(function (n) {
        return "## " + n.title + "\n- Type: " + n.type + "\n- Status: " + n.status + "\n\n" + n.body + "\n";
      }).join("\n---\n\n");
      const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = "por-jirayu-math-notebook.md";
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
      showToast("ส่งออกไฟล์ .md เรียบร้อยแล้ว");
    });

    runSolver(); renderDiscInputs(); calcDisc(); renderNotes();
    window.addEventListener("resize", function () { requestAnimationFrame(drawPoly); });
  }

  /* =========================================================
     7. BOOTSTRAP BY CURRENT PAGE
  ========================================================= */
  window.addEventListener("load", function () {
    const page = document.body.getAttribute("data-page");
    if (page === "principles") initPrinciplesPage();
    if (page === "learn") initLearnPage();
    if (page === "p-02") initP2Page();
    if (page === "lab") initLabPage();
    renderMath(document.body);
  });
})();
