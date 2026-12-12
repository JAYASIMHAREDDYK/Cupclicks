import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DATASETS_DIR = path.resolve(__dirname, '../../../datasets');

describe('Independent evaluation dataset integrity', () => {
  it('contains 15 synthetic resumes across PDF, DOCX, and TXT and valid ground_truth.json', () => {
    const gtPath = path.join(DATASETS_DIR, 'ground_truth.json');
    expect(fs.existsSync(gtPath)).toBe(true);

    const gt = JSON.parse(fs.readFileSync(gtPath, 'utf-8'));
    expect(gt.candidates).toHaveLength(15);

    const formats = new Set();
    let injectionCount = 0;

    for (const c of gt.candidates) {
      const fullPath = path.join(DATASETS_DIR, c.filename);
      expect(fs.existsSync(fullPath)).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBeGreaterThan(200);
      formats.add(path.extname(c.filename).toLowerCase());
      if (c.prompt_injection_test) injectionCount += 1;
    }

    expect(formats.has('.pdf')).toBe(true);
    expect(formats.has('.docx')).toBe(true);
    expect(formats.has('.txt')).toBe(true);
    expect(injectionCount).toBeGreaterThanOrEqual(2);

    expect(fs.existsSync(path.join(DATASETS_DIR, 'jobs/primary_jd.txt'))).toBe(true);
    expect(fs.existsSync(path.join(DATASETS_DIR, 'jobs/revised_jd.txt'))).toBe(true);
  });
});
