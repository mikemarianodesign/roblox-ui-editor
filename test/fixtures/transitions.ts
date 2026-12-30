export const doc: any = { version: 1, styles: [
  { class: 'TextButton', id: 'st', name: 'Pill', props: { BackgroundColor3: '#000000', AutoButtonColor: false }, when: { ':Hover': { BackgroundColor3: '#808080' }, ':Selected': { BackgroundColor3: '#ffffff', Rotation: 90 } }, transition: { time: 0.2, style: 'Linear', when: { ':Selected': { time: 0.8, style: 'Linear', props: { Rotation: { time: 0.4, style: 'Linear', delay: 0.2 } } } } }, children: [{ class: 'UIStroke', id: 'sts', props: { Thickness: 1 }, when: { ':Selected': { Thickness: 5 } } }] }],
screens: [{ class: 'ScreenGui', id: 'g', name: 'Gui', children: [
  { class: 'TextButton', id: 'a', name: 'A', styles: ['st'], props: { Size: [0, 80, 0, 40], Position: [0, 20, 0, 80], Text: 'A' }, interaction: { does: 'Switch', value: false } },
  // Its own timing over its style's, with nothing else of its own.
  { class: 'TextButton', id: 'b', name: 'B', styles: ['st'], props: { Size: [0, 80, 0, 40], Position: [0, 120, 0, 80], Text: 'B' }, transition: { time: 0.5, style: 'Linear' }, interaction: { does: 'OpenClose', target: 'w' } },
  { class: 'Frame', id: 'w', name: 'W', props: { Visible: false, Size: [0, 200, 0, 100], Position: [0, 20, 0, 160] }, motion: { from: 'Bottom', time: 0.4, style: 'Linear', close: { from: 'Fade', time: 0.6, style: 'Linear', direction: 'Out' } }, children: [
    { class: 'Frame', id: 'x', name: 'X', props: { Size: [0, 50, 0, 50] }, motion: { from: 'Scale', time: 0.2, style: 'Linear', delay: 0.4 } }] }] }] }
