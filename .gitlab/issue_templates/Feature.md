<!-- Search first: https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/?state=all -->

### Problem to solve

<!-- What is missing or wrong about the Rebased you got? -->

### Proposal

### Which part

- [ ] CLI — `src/node/`, what is fetched and written to `tmp/`
- [ ] Web app — `src/pages/`, `src/components/`, what is rendered
- [ ] Pipeline — `.gitlab-ci.yml`, how a fork runs and publishes

### Constraints this has to clear

- [ ] Publishes nothing the subject cannot already see publicly. If it needs private work, name the aggregate — a count, a duration, a date — that stands in for the content.
- [ ] Works in a fork in any namespace, on GitLab.com and on self-managed.
- [ ] Works with a fine-grained token, or records a missing run capability rather than counting the figure to zero.

/label ~"type::feature"
