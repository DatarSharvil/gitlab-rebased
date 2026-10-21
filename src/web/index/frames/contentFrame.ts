interface FrameCells {
  copy: string;
  visualisation: string;
}

const COPY = 'gl-w-full gl-min-w-0 gl-justify-self-start md:gl-row-start-1 md:gl-max-w-[27rem]';
const VISUALISATION =
  'gl-relative gl-aspect-square gl-w-[min(100%,28vh)] gl-justify-self-center md:gl-row-start-1 md:gl-w-[min(100%,44vh)]';

export const contentFrameCells = (flip: boolean): FrameCells => ({
  copy: `${COPY} ${flip ? 'md:gl-col-start-8 md:gl-col-end-13' : 'md:gl-col-start-1 md:gl-col-end-6'}`,
  visualisation: `${VISUALISATION} ${flip ? 'md:gl-col-start-1 md:gl-col-end-7' : 'md:gl-col-start-7 md:gl-col-end-13'}`,
});
