# POR JIRAYU — MATHEMATICAL PRINCIPLES

**หลักการคณิตศาสตร์ โดย ป๋อ จิรายุ คุ้มสุวรรณวงค์**

> "Understand the Principle. Prove the Truth. Build New Ideas."

Live URL: https://jiloo271.github.io/P2/

## Project Structure (Multi-Page Architecture)

```text
P2/
├── index.html          # หน้าแรก (Home)
├── principles.html     # หลักการของป๋อ 6 ประการ
├── learn.html          # บทเรียนคณิตศาสตร์ 12 หมวดหมู่ + พจนานุกรม (#dictionary)
├── p-02.html           # คลังผลงานคณิตศาสตร์ + บทพิสูจน์ P-02 และแบบจำลอง Affine Chart
├── lab.html            # Proof Laboratory (7 เครื่องมือโต้ตอบ)
├── about.html          # เกี่ยวกับผู้สร้าง ป๋อ จิรายุ คุ้มสุวรรณวงค์
├── sitemap.xml         # แผนผังเว็บไซต์ครบทุกหน้า
├── robots.txt          # กติกาการเก็บข้อมูลสำหรับ Search Engine
├── llms.txt            # เอกสารสรุปสำหรับ AI/LLM
├── README.md           # เอกสารโครงการ
└── assets/
    ├── styles.css      # Design System กลาง
    └── app.js          # โมดูลข้อมูล บทเรียน Canvas และเครื่องมือคำนวณ
```

## Local Preview (Termux / Linux / Desktop)

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

เปิดเบราว์เซอร์ไปที่ `http://127.0.0.1:8765/`

## Limitations

- เครื่องมือคำนวณเชิงตัวเลขทำงานด้วย IEEE 754 Double Precision สำหรับพหุนามดีกรี 1–3
- Proof Assistant เป็นเครื่องมือช่วยตรวจสอบโครงสร้างการให้เหตุผลและทดสอบตัวอย่างโต้แย้งเชิงตัวเลข ไม่ใช่ Formal Theorem Prover
- การมี SEO Metadata, `sitemap.xml` และ `llms.txt` ช่วยจัดระเบียบข้อมูลให้ชัดเจนขึ้น แต่ไม่ได้รับประกันอันดับการค้นหาหรือการเก็บข้อมูลของทุกระบบ AI

## Creator Credit

Created & Developed by  
**POR JIRAYU KUMSUWANWONG**  
**ป๋อ จิรายุ คุ้มสุวรรณวงค์**

*THINK BEYOND FORMULAS. PROVE BEYOND DOUBT.*

© 2026 POR JIRAYU. All Rights Reserved.
