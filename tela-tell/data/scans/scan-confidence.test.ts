import {
  assessScanReliability,
  CONFIDENCE_HIGH_THRESHOLD,
  CONFIDENCE_LOW_THRESHOLD,
  DEFAULT_UNSURE_THRESHOLDS,
  getConfidenceLabel,
  getConfidenceLevel,
  getSignificantFibers,
  UNSURE_MIN_CONFIDENCE_PERCENT,
  UNSURE_MIN_MARGIN_POINTS,
} from '@/data/scans/scan-confidence';

describe('assessScanReliability', () => {
  it('is reliable for a clear top fiber', () => {
    const result = assessScanReliability([
      { material: 'Cotton', percentage: 82 },
      { material: 'Linen', percentage: 12 },
      { material: 'Rayon', percentage: 6 },
    ]);
    expect(result).toEqual({ reliable: true, reason: null, topPercent: 82, marginPoints: 70 });
  });

  it('is unsure when the top fiber is below the confidence floor, which is the existing low tier', () => {
    expect(UNSURE_MIN_CONFIDENCE_PERCENT).toBe(CONFIDENCE_LOW_THRESHOLD);

    const result = assessScanReliability([
      { material: 'Cotton', percentage: UNSURE_MIN_CONFIDENCE_PERCENT - 1 },
      { material: 'Linen', percentage: 20 },
      { material: 'Rayon', percentage: 21 },
    ]);
    expect(result.reliable).toBe(false);
    expect(result.reason).toBe('low_confidence');
    expect(result.topPercent).toBe(UNSURE_MIN_CONFIDENCE_PERCENT - 1);
  });

  it('treats exactly the confidence floor as reliable', () => {
    const result = assessScanReliability([
      { material: 'Cotton', percentage: UNSURE_MIN_CONFIDENCE_PERCENT },
      { material: 'Linen', percentage: 100 - UNSURE_MIN_CONFIDENCE_PERCENT },
    ]);
    expect(result.reliable).toBe(true);
  });

  it('is unsure when the top two fibers are too close, even above the floor', () => {
    const lowFloor = { ...DEFAULT_UNSURE_THRESHOLDS, minConfidencePercent: 30 };
    const result = assessScanReliability(
      [
        { material: 'Cotton', percentage: 40 },
        { material: 'Rayon', percentage: 35 },
        { material: 'Linen', percentage: 25 },
      ],
      lowFloor,
    );
    expect(result).toMatchObject({ reliable: false, reason: 'close_call', marginPoints: 5 });
  });

  it('with the shipped thresholds, the margin check alone never fires above the floor', () => {
    const worst = assessScanReliability([
      { material: 'Cotton', percentage: UNSURE_MIN_CONFIDENCE_PERCENT },
      { material: 'Rayon', percentage: 100 - UNSURE_MIN_CONFIDENCE_PERCENT },
    ]);
    expect(worst.marginPoints).toBeGreaterThanOrEqual(UNSURE_MIN_MARGIN_POINTS);
    expect(worst.reliable).toBe(true);
  });

  it('reports the low-confidence reason first when both checks would fail', () => {
    const result = assessScanReliability([
      { material: 'Cotton', percentage: 34 },
      { material: 'Rayon', percentage: 33 },
      { material: 'Linen', percentage: 33 },
    ]);
    expect(result.reason).toBe('low_confidence');
  });

  it('counts a missing runner-up as 0, so a lone high-confidence fiber is reliable', () => {
    expect(assessScanReliability([{ material: 'Cotton', percentage: 90 }])).toMatchObject({
      reliable: true,
      marginPoints: 90,
    });
  });

  it('leaves a scan with no compositions reliable, so old or empty rows never change meaning', () => {
    expect(assessScanReliability([]).reliable).toBe(true);
    expect(assessScanReliability(undefined).reliable).toBe(true);
    expect(assessScanReliability(null).reliable).toBe(true);
  });

  it('does not mutate its input', () => {
    const input = [
      { material: 'Rayon', percentage: 20 },
      { material: 'Cotton', percentage: 50 },
    ];
    const copy = input.map((item) => ({ ...item }));
    assessScanReliability(input);
    expect(input).toEqual(copy);
  });

  it('downgrades to close_call when hierarchicalDisagreement is true, even with an 80%/20% (60-pt) margin', () => {
    const result = assessScanReliability(
      [
        { material: 'Cotton', percentage: 80 },
        { material: 'Rayon', percentage: 20 },
      ],
      undefined,
      { hierarchicalDisagreement: true },
    );
    expect(result).toEqual({ reliable: false, reason: 'close_call', topPercent: 80, marginPoints: 60 });
  });

  it('keeps low_confidence first when top percent is below the floor and hierarchicalDisagreement is also true', () => {
    const result = assessScanReliability(
      [
        { material: 'Cotton', percentage: 54 },
        { material: 'Rayon', percentage: 40 },
      ],
      undefined,
      { hierarchicalDisagreement: true },
    );
    expect(result).toEqual({ reliable: false, reason: 'low_confidence', topPercent: 54, marginPoints: 14 });
  });
});

describe('getConfidenceLevel', () => {
  it('returns high at and above the high threshold', () => {
    expect(getConfidenceLevel(CONFIDENCE_HIGH_THRESHOLD)).toBe('high');
    expect(getConfidenceLevel(100)).toBe('high');
  });

  it('returns moderate between the low and high thresholds', () => {
    expect(getConfidenceLevel(CONFIDENCE_HIGH_THRESHOLD - 1)).toBe('moderate');
    expect(getConfidenceLevel(CONFIDENCE_LOW_THRESHOLD)).toBe('moderate');
  });

  it('returns low below the low threshold', () => {
    expect(getConfidenceLevel(CONFIDENCE_LOW_THRESHOLD - 1)).toBe('low');
    expect(getConfidenceLevel(0)).toBe('low');
  });
});

describe('getConfidenceLabel', () => {
  it('labels each confidence level', () => {
    expect(getConfidenceLabel(90)).toBe('High confidence');
    expect(getConfidenceLabel(65)).toBe('Moderate confidence');
    expect(getConfidenceLabel(10)).toBe('Low confidence');
  });
});

describe('getSignificantFibers', () => {
  it('drops fibers below the minimum percent and sorts by percent descending', () => {
    const result = getSignificantFibers([
      { material: 'Cotton', percentage: 40 },
      { material: 'Polyester', percentage: 10 },
      { material: 'Rayon', percentage: 50 },
    ]);

    expect(result).toEqual([
      { material: 'Rayon', percentage: 50 },
      { material: 'Cotton', percentage: 40 },
    ]);
  });

  it('respects a custom minimum percent', () => {
    const compositions = [
      { material: 'Cotton', percentage: 60 },
      { material: 'Polyester', percentage: 20 },
    ];

    expect(getSignificantFibers(compositions, 25)).toEqual([
      { material: 'Cotton', percentage: 60 },
    ]);
  });

  it('does not mutate the input array', () => {
    const compositions = [
      { material: 'Cotton', percentage: 40 },
      { material: 'Rayon', percentage: 50 },
    ];
    const original = [...compositions];

    getSignificantFibers(compositions);

    expect(compositions).toEqual(original);
  });
});

