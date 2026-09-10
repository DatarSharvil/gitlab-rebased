// The Rebased story's deck, in the order the reader swipes through it. The template renders one
// block per entry and takes each slide's index from the position here, so this list is the count
// of the progress dots, the bound of the navigation arrows and the wash behind every slide.
//
// `as const` narrows `slide.id` to the ids declared here, so content addressed to any other fails
// `compile:vue` rather than rendering an empty slide.
export const storySlides = [
  { id: 'intro', gradient: 'from-purple-600 via-pink-500 to-orange-400' },
  { id: 'total-mrs', gradient: 'from-blue-600 via-cyan-500 to-teal-400' },
  { id: 'lines-of-code', gradient: 'from-green-500 via-emerald-500 to-teal-500' },
  { id: 'active-days', gradient: 'from-amber-500 via-orange-500 to-red-500' },
  { id: 'busiest-month', gradient: 'from-violet-600 via-purple-500 to-fuchsia-500' },
  { id: 'collaborators', gradient: 'from-rose-500 via-pink-500 to-purple-500' },
  { id: 'top-project', gradient: 'from-cyan-500 via-blue-500 to-indigo-500' },
  { id: 'languages', gradient: 'from-lime-500 via-green-500 to-emerald-500' },
  { id: 'code-reviews', gradient: 'from-fuchsia-500 via-pink-500 to-rose-500' },
  { id: 'issues-epics', gradient: 'from-indigo-500 via-purple-500 to-pink-500' },
  { id: 'cycle-time', gradient: 'from-teal-500 via-cyan-500 to-blue-500' },
  { id: 'personality', gradient: 'from-orange-500 via-red-500 to-pink-500' },
  { id: 'outro', gradient: 'from-purple-600 via-pink-500 to-orange-400' },
] as const;
