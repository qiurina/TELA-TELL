import { getPrimaryFiberResult } from '@/features/results/lib/primary-fiber-result';

describe('getPrimaryFiberResult', () => {
  it('keeps the primary classification consistent with a non-synthetic top prediction', () => {
    expect(
      getPrimaryFiberResult('Abaca', [
        { material: 'Abaca', percentage: 96 },
        { material: 'Polyester', percentage: 4 },
      ]),
    ).toEqual({ fiber: 'Abaca', confidence: 96, classification: 'Not Synthetic' });
  });

  it('classifies a synthetic top prediction as Synthetic', () => {
    expect(
      getPrimaryFiberResult('Polyester', [
        { material: 'Polyester', percentage: 91 },
        { material: 'Cotton', percentage: 9 },
      ]),
    ).toEqual({ fiber: 'Polyester', confidence: 91, classification: 'Synthetic' });
  });

  it('does not invent a classification for an unsupported prediction', () => {
    expect(
      getPrimaryFiberResult('Unknown material', [
        { material: 'Unknown material', percentage: 80 },
      ]),
    ).toBeNull();
  });
});
