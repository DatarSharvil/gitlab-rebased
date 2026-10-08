import type { PublishedData } from '~/cli/published_data';

export const impactData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  networkGraph: report.network_graph,
});
