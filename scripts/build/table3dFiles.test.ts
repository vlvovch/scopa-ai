import { describe, expect, it } from 'vitest';
import { table3dFiles } from './table3dFiles';

const script = (name: string, imports: string[] = [], css: string[] = [], isDynamicEntry = false) => ({
  fileName: `assets/${name}-hash.js`, name: name.replace('table3d-', ''), imports: imports.map((file) => `assets/${file}-hash.js`),
  isDynamicEntry, viteMetadata: { importedCss: new Set(css) },
});
const bundleOf = (...outputs: Array<{ fileName: string }>) => Object.fromEntries(outputs.map((output) => [output.fileName, output]));

describe('table3dFiles', () => {
  const view = script('table3d-TableView', ['index', 'table3d-three'], ['assets/TableView-hash.css'], true);
  const others = [
    script('index', ['table3d-three']),
    script('gemini', [], [], true),
    script('table3d-three'),
    script('table3d-skeleton', ['table3d-three', 'table3d-Habit']),
    script('table3d-Habit', ['table3d-skeleton']),
    script('table3d-furbo', ['table3d-skeleton', 'table3d-three', 'index'], [], true),
    { fileName: 'assets/TableView-hash.css' },
  ];

  it('lists what each part needs besides the view and the app', () => {
    expect(table3dFiles(bundleOf(view, ...others))).toEqual({
      TableView: ['assets/table3d-TableView-hash.js', 'assets/TableView-hash.css', 'assets/table3d-three-hash.js'],
      furbo: ['assets/table3d-furbo-hash.js', 'assets/table3d-skeleton-hash.js', 'assets/table3d-Habit-hash.js'],
    });
  });

  it('throws when the view has another name', () => {
    expect(() => table3dFiles(bundleOf(...others))).toThrow(/TableView/);
  });
});
