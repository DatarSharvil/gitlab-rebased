import { ClientError, type GraphQLResponse } from 'graphql-request';

export interface CapturedResponse {
  status: number;
  body: string;
  data?: unknown;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
}

export const clientErrorFrom = (response: CapturedResponse): ClientError =>
  new ClientError({ headers: new Headers(), ...response } as unknown as GraphQLResponse, {
    query: 'query IssuesAsAuthor($username: String!) { issues(authorUsername: $username) { nodes { title } } }',
    variables: { username: 'someone' },
  });

// Captured from salsa.debian.org and gitlab.gnome.org: issueAuthoredQuery on CE, HTTP 200 with three errors, no data.
const ceValidationErrors = [
  {
    message: "Field 'weight' doesn't exist on type 'Issue'",
    locations: [{ line: 26, column: 9 }],
    path: ['query IssuesAsAuthor', 'issues', 'nodes', 'weight'],
    extensions: { code: 'undefinedField', typeName: 'Issue', fieldName: 'weight' },
  },
  {
    message: "Field 'epic' doesn't exist on type 'Issue'",
    locations: [{ line: 39, column: 9 }],
    path: ['query IssuesAsAuthor', 'issues', 'nodes', 'epic'],
    extensions: { code: 'undefinedField', typeName: 'Issue', fieldName: 'epic' },
  },
  {
    message: "Field 'blockedByIssues' doesn't exist on type 'Issue'",
    locations: [{ line: 44, column: 9 }],
    path: ['query IssuesAsAuthor', 'issues', 'nodes', 'blockedByIssues'],
    extensions: { code: 'undefinedField', typeName: 'Issue', fieldName: 'blockedByIssues' },
  },
];

export const ceValidationResponse: CapturedResponse = {
  status: 200,
  errors: ceValidationErrors,
  body: JSON.stringify({ errors: ceValidationErrors }),
};

// Captured against gitlab.com: one field raised, siblings resolved — 200 with `errors` and `data`, no `extensions`.
export const partialResolutionResponse = (title: string): CapturedResponse => {
  const data = {
    issues: {
      nodes: [
        {
          iid: '4181',
          title,
          description: 'Board deck attached, please do not circulate outside the working group.',
          confidential: true,
        },
      ],
    },
    runners: null,
  };
  const errors = [
    {
      message:
        "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
      locations: [{ line: 13, column: 5 }],
      path: ['runners'],
    },
  ];

  return { status: 200, data, errors, body: JSON.stringify({ data, errors }) };
};

// graphql-ruby's `Schema::Timeout` raises `Timeout on <Type>.<field>` per field it stopped, inside a 200.
export const timeoutErrors = (...fields: string[]): { message: string }[] =>
  fields.map((field) => ({ message: `Timeout on ${field}` }));

export const timeoutResponse = (...fields: string[]): CapturedResponse => {
  const errors = timeoutErrors(...fields);

  return { status: 200, errors, body: JSON.stringify({ errors }) };
};

// Captured from gitlab.com: `GraphqlController`'s answer where a statement timeout cancels the query.
export const requestTimedOutResponse: CapturedResponse = {
  status: 503,
  errors: [{ message: 'Request timed out. Please try a less complex query or a smaller set of records.' }],
  body: '{"errors":[{"message":"Request timed out. Please try a less complex query or a smaller set of records."}]}',
};

// Not GraphQL JSON, so `runRequest` builds the error from status and body alone: no `errors` array to report from.
export const proxyFailureResponse: CapturedResponse = {
  status: 502,
  body: '<!DOCTYPE html>\n<html>\n<head><title>502 Bad Gateway</title></head>\n<body>502 Bad Gateway</body>\n</html>',
};
