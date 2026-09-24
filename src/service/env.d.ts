declare namespace App {
  interface Locals {
    /** The report page a route rendered, as `SITE_PAGES` spells it, for the middleware to count it under. */
    page?: string;
  }
}
