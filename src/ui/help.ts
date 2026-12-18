import { openExternal } from '../native';
import { HELP_URL } from './dialogs';

/** Help → Help and FAQ (F1): the guide on the website, in the default browser. Inkly itself makes no network request. */
export const openHelp = () => void openExternal(HELP_URL);
