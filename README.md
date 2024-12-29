
# Requirements

Your profile must be Public if you are not the same user as the one you are querying (which is recommended so that you don't expose your private data). We use the query under `user_fetch.ts` to get the user's profile information. If you want data like Epics, we use that query's information to find groups and projects that the user is a member of (and query Epics that way).


# GitLab Wrapped CLI

## Rate Limiting

We handle rate limiting according to [GitLab.com's Rate Limits](https://docs.gitlab.com/ee/user/gitlab_com/index.html#gitlabcom-specific-rate-limits). 
We set the rate threshold to 1500 requests per minute, under the 2000 limit for concurrency reasons. 

## Security

It is *strongly* recommended you use an *alternative* (public) user's access token. This can be a done by creating a new personal user account in your GitLab instance and setting their profile to public.

This is so that the API calls are made as the public user, and not the user you are querying. Using an alternative token can prevent you from accidentally exposing your organization's private data.


### Handling Access Levels

For Data Summarization, we separate the data into public and private. Public is data that is accessible to the internet, and private can be both internal/members only/confidential/etc.

The Wrapped CLI tries to handle data access levels as closely and best as possible according to the following documentation:

#### Group Validation
When an item can be under a GitLab Group, we run permissions checks according to [Group Access Permissions](https://docs.gitlab.com/ee/user/group/access_and_permissions.html). Here are the checks we run:
  - Visibility is checked in [`group_info_client.ts`](src/node/groups/group_info_client.ts)
  - We validate the following:
    - The group ID in question exists
    - The group is `public` or not
    - All parent groups are `public` or not
    - There are no parent groups with `ip_restriction_ranges` populated
    - There are no parent groups with `share_with_group_lock` populated
    

#### Project Validation
When an item can be under a GitLab Project, we run permissions checks according to [Project Visibility Levels](https://docs.gitlab.com/ee/administration/settings/visibility_and_access_controls.html#restrict-visibility-levels). Here are the checks we run:
  - Visibility is checked in [`project_info_client.ts`](src/node/projects/project_info_client.ts)
  - We validate the following:
    - The project ID in question exists
    - The project is `public` or not
    - All parent groups are `public` or not using the [Group Validation](#group-validation) logic
    - The project has `repository_access_level` set to `enabled`
    - The project has `merge_requests_access_level` set to `enabled`
    - The project has `issues_access_level` set to `enabled`

#### Issues Validation

Issues use both the [Group Validation](#group-validation) and [Project Validation](#project-validation) logic.

Additionally, we validate the following:
- The issue is not confidential
- The `issues_access_level` is set to `enabled`

#### Merge Requests Validation

Merge Requests use both the [Group Validation](#group-validation) and [Project Validation](#project-validation) logic.
Additionally, we validate the following:
- The MR is not confidential
- The `merge_requests_access_level` is set to `enabled`
