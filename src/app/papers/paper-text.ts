import { PaperPage, PaperShot, PaperText } from './papers';
import { PAPER_SHOTS_DE, PAPERS_DE } from './papers.de';
import { PAPER_SHOTS_FR, PAPERS_FR } from './papers.fr';

// Apart from papers.ts, which every page loads (the price tiers), so the German and French texts load only with the pages that show them

const TRANSLATED: Record<string, Record<string, PaperText>> = { de: PAPERS_DE, fr: PAPERS_FR };
const SHOT_CAPTIONS: Record<string, Record<string, string>> = { de: PAPER_SHOTS_DE, fr: PAPER_SHOTS_FR };

/** The paper's texts in this language; English when it has no translation */
export function paperText(paper: PaperPage, language: string): PaperText {
  if (language === 'nl') return paper.nl;
  return TRANSLATED[language]?.[paper.slug] ?? paper.en;
}

/** A photo's caption (its alt text) in this language */
export function shotAlt(shot: PaperShot, language: string): string {
  if (language === 'nl') return shot.nl;
  return SHOT_CAPTIONS[language]?.[shot.file] ?? shot.en;
}
