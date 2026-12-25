export type ExamSheet = 'none' | 'grid' | 'submit' | 'leave';

/**
 * The sheet after one sheet reports that it closed (Esc, backdrop tap or its own close). Only the sheet that is
 * currently open may reset the state to "none": a late close from a sheet that was already replaced (the grid, after
 * "জমা দাও" switched to the submit sheet) changes nothing. Belt and braces with `shouldNotifyClose` in Dialog.
 */
export const sheetAfterClose = (
  current: ExamSheet,
  closed: Exclude<ExamSheet, 'none'>,
): ExamSheet => (current === closed ? 'none' : current);

/** OV-15 "জমা দাও" hands over to OV-16 (the confirmation). */
export const sheetAfterGridSubmit = (current: ExamSheet): ExamSheet =>
  current === 'grid' ? 'submit' : current;
