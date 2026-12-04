export interface ShootOverviewOrigin {
  rect: Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;
  imageUrl?: string;
  trigger: HTMLButtonElement;
}
