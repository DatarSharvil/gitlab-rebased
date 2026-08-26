import { markRaw } from "vue";
import EPIC_ICON from "../../../assets/icons/epic-closed.svg?component";
import ISSUE_ICON from "../../../assets/icons/issue-closed.svg?component";
import MR_ICON from "../../../assets/icons/merge-request-closed.svg?component";

export const icons = {
    epic: markRaw(EPIC_ICON),
    issue: markRaw(ISSUE_ICON),
    mr: markRaw(MR_ICON),
};
