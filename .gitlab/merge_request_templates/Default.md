## What does this MR do and why?

%{first_multiline_commit}

<!-- If this addresses an issue, link it: Closes #NN -->

## Before review

- [ ] Every commit is signed off (`git commit -s`).
- [ ] Ran all [pre-merge-request commands](https://gitlab.com/gitlab-org/gitlab-rebased/-/blob/main/CONTRIBUTING.md#before-you-open-a-merge-request)

## Data handling

<!--
Delete this section only if the diff touches none of src/node/issues/,
src/node/merge_request/, src/node/epics/, src/node/network_graph/, src/node/user_info/,
src/node/projects/, src/node/groups/, src/node/etl_processor.ts, and renders nothing
they produce.
-->

> Nothing the user cannot already see publicly may appear in the published output.

- [ ] Takes the computed `isPrivate` verdict and fails closed when it cannot be reached. A raw `visibility` field may narrow that answer, never replace it.
- [ ] Every linked object — epic, blocking issue, ancestor — carries its own verdict, not its parent's.
- [ ] Private records contribute aggregates only: a count, a duration, a date. Nothing itemised, no title, path, URL or username.
- [ ] No new prop carries private content into a `client:only` island. A field guarded in a template is still serialised into the HTML.
- [ ] No project path, group path or issue title is interpolated outside `logger.safe`/`loggableRef`. A fork's job log is as public as the fork.

## Pipeline

<!-- Delete this section if the diff touches neither .gitlab-ci.yml nor astro.config.ts. -->

- [ ] Runs in a fork in any namespace.
- [ ] `pages` is `when: never` on the canonical project, so this pipeline never exercised it. If the change reaches `pages`, link a fork pipeline that ran it.

/assign me
