import type {RobotPalette} from '@conclavia/avatar-kit/characters/robot';
import {dailyRobotPalette} from './daily-robot-theme';

/** The warm studio portrait, available for Alex's performance review. */
export const dailyStudioTrialPalette:RobotPalette={
  ...dailyRobotPalette,finish:'studio',handStyle:'anatomical',
  face:'#faefdb',faceShade:'#c9bca6',screen:'#f6ecdb',shell:'#565f60',shellLight:'#c7d0ca',
  jacket:'#183644',jacketLight:'#4b6670',jacketShade:'#0a2330',
  accent:'#eee6d6',accentShade:'#aabbbb',lip:'#725243',iris:'#397275',
};
