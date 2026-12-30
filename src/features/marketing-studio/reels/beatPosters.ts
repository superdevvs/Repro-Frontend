// Tiny local copies keep the timeline and first paint independent of 19
// competing photo requests. Full quality assets remain the only export input.
import still1 from './beatPosters/1.webp?inline';
import still2 from './beatPosters/2.webp?inline';
import still3 from './beatPosters/3.webp?inline';
import still4 from './beatPosters/4.webp?inline';
import still5 from './beatPosters/5.webp?inline';
import still6 from './beatPosters/6.webp?inline';
import still7 from './beatPosters/7.webp?inline';
import still8 from './beatPosters/8.webp?inline';
import still9 from './beatPosters/9.webp?inline';
import still10 from './beatPosters/10.webp?inline';
import still11 from './beatPosters/11.webp?inline';
import still12 from './beatPosters/12.webp?inline';
import still13 from './beatPosters/13.webp?inline';
import still14 from './beatPosters/14.webp?inline';
import still15 from './beatPosters/15.webp?inline';
import still16 from './beatPosters/16.webp?inline';
import still17 from './beatPosters/17.webp?inline';
import still18 from './beatPosters/18.webp?inline';
import still19 from './beatPosters/19.webp?inline';

const posters = [still1, still2, still3, still4, still5, still6, still7, still8, still9, still10, still11, still12, still13, still14, still15, still16, still17, still18, still19];

export function beatPoster(key: string) {
  return key.startsWith('demo-photo:') ? posters[Number(key.slice(11)) - 1] : undefined;
}
