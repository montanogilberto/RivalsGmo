/** The main way to point is a finger: a phone or a tablet. A laptop with a touch screen still counts as a computer. */
export const isTouch = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
