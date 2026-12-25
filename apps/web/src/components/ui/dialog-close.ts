/**
 * Whether a native `<dialog>` close event should reach the parent's `onClose`.
 *
 * `<dialog>.close()` (which `Dialog` calls when its `open` prop turns false) fires its `close` event asynchronously,
 * after React has already rendered the parent's next state. Only a close the user caused (Esc, backdrop) arrives while
 * the `open` prop is still true. A close the parent itself asked for must stay silent, or a hand-over such as the
 * exam grid's "জমা দাও" (OV-15 sets the sheet to "submit") would be undone by the grid's late close event.
 */
export const shouldNotifyClose = (openProp: boolean): boolean => openProp;
