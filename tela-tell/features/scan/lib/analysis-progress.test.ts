import {
  analysisProgressFraction,
  analysisProgressLabel,
  analysisProgressTitle,
} from '@/features/scan/lib/analysis-progress';

describe('analysis progress', () => {
  it('only moves the bar forward through the stages', () => {
    const fractions = [
      analysisProgressFraction(null),
      analysisProgressFraction({ stage: 'loading_model' }),
      analysisProgressFraction({ stage: 'reading_photo', photo: 1, photos: 3 }),
      analysisProgressFraction({ stage: 'reading_photo', photo: 2, photos: 3 }),
      analysisProgressFraction({ stage: 'reading_photo', photo: 3, photos: 3 }),
      analysisProgressFraction({ stage: 'saving' }),
    ];
    for (let i = 1; i < fractions.length; i += 1) {
      expect(fractions[i]).toBeGreaterThan(fractions[i - 1]);
    }
    expect(fractions[fractions.length - 1]).toBeLessThan(1);
  });

  it('counts photos only for a burst', () => {
    expect(analysisProgressLabel({ stage: 'reading_photo', photo: 2, photos: 3 })).toBe(
      'Identifying fabric · photo 2 of 3',
    );
    expect(analysisProgressLabel({ stage: 'reading_photo', photo: 1, photos: 1 })).toBe('Identifying fabric…');
    expect(analysisProgressLabel(null)).toBe('Preparing the fabric identifier…');
    expect(analysisProgressLabel({ stage: 'saving' })).toBe('Saving your scan…');
  });

  it('reports the separate material-gate stages', () => {
    expect(analysisProgressFraction({ stage: 'loading_eligibility_model' })).toBe(0.1);
    expect(
      analysisProgressLabel({ stage: 'checking_eligibility_photo', photo: 2, photos: 3 }),
    ).toBe('Photo 2 of 3');
  });

  it('uses a phase-specific shopper-facing title', () => {
    expect(analysisProgressTitle({ stage: 'loading_eligibility_model' })).toBe('Checking material...');
    expect(analysisProgressTitle({ stage: 'checking_eligibility_photo', photo: 1, photos: 3 })).toBe(
      'Checking material...',
    );
    expect(analysisProgressTitle({ stage: 'loading_model' })).toBe('Identifying Fabric');
    expect(analysisProgressTitle({ stage: 'saving' })).toBe('Saving Scan');
  });
});
