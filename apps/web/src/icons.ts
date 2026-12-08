import { provideIcons } from '@ng-icons/core';
import {
  lucideCalendarClock, lucideCheck, lucideChevronDown, lucideCircleAlert, lucideCircleCheck, lucideCopy, lucideEye, lucideHistory,
  lucideInfo, lucideLogOut, lucidePencil, lucidePlus, lucideRefreshCw, lucideSend, lucideTrash2, lucideUserRound, lucideX,
} from '@ng-icons/lucide';
import { simpleLine } from '@ng-icons/simple-icons';

/** The spartan-ng icon set (lucide via ng-icons) plus the LINE brand mark. */
export const icons = provideIcons({
  lucideCalendarClock, lucideCheck, lucideChevronDown, lucideCircleAlert, lucideCircleCheck, lucideCopy, lucideEye, lucideHistory,
  lucideInfo, lucideLogOut, lucidePencil, lucidePlus, lucideRefreshCw, lucideSend, lucideTrash2, lucideUserRound, lucideX, simpleLine,
});
