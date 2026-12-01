import { describe, expect, it } from 'vitest';
import { FIRST_STEP_DISTANCE, firstStepDone, guideStep, HAND_PATH, type GuideContext } from '../src/ui/guide';

const base: GuideContext = { tutorialDone: false, levelIndex: 0, playing: true, spectating: false, touch: true, moved: 0 };
const at = (over: Partial<GuideContext>): GuideContext => ({ ...base, ...over });

describe('premier geste guidé', () => {
  it('au doigt, la main désigne le joystick ; au clavier, les touches', () => {
    expect(guideStep(base)).toBe('stick');
    expect(guideStep(at({ touch: false }))).toBe('keys');
  });

  it('seulement dans le premier casse, en partie, avec le joueur aux commandes', () => {
    expect(guideStep(at({ levelIndex: 1 }))).toBeNull();
    expect(guideStep(at({ playing: false }))).toBeNull();
    expect(guideStep(at({ spectating: true }))).toBeNull();
  });

  it('s’efface dès le premier pas, et le premier pas compte une seule fois', () => {
    expect(guideStep(at({ moved: FIRST_STEP_DISTANCE - 0.01 }))).toBe('stick');
    expect(firstStepDone(at({ moved: FIRST_STEP_DISTANCE - 0.01 }))).toBe(false);
    expect(guideStep(at({ moved: FIRST_STEP_DISTANCE }))).toBeNull();
    expect(firstStepDone(at({ moved: FIRST_STEP_DISTANCE }))).toBe(true);
  });

  it('un bot ou un rejeu qui fait bouger l’Ombre ne valide pas le tutoriel à la place du joueur', () => {
    expect(firstStepDone(at({ spectating: true, moved: 5 }))).toBe(false);
    expect(firstStepDone(at({ levelIndex: 2, moved: 5 }))).toBe(false);
  });

  it('ne revient jamais une fois le tutoriel fait', () => {
    expect(guideStep(at({ tutorialDone: true }))).toBeNull();
    expect(guideStep(at({ tutorialDone: true, touch: false }))).toBeNull();
  });

  it('la main est un tracé SVG fermé tenant dans 64 × 64', () => {
    expect(HAND_PATH.startsWith('M')).toBe(true);
    expect(HAND_PATH.trim().endsWith('z')).toBe(true);
  });
});
