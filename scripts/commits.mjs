const query = `query ($login: String!, $from: DateTime!) {
  user(login: $login) { contributionsCollection(from: $from) {
    totalCommitContributions restrictedContributionsCount hasAnyRestrictedContributions
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    commitContributionsByRepository(maxRepositories: 100) {
      repository { name isPrivate } contributions(first: 100) { totalCount nodes { occurredAt commitCount } }
    } } } }`;
const from = new Date(Date.now() - 180 * 864e5).toISOString();
const r = await fetch("https://api.github.com/graphql", { method: "POST", headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }, body: JSON.stringify({ query, variables: { login: "razucodes", from } }) });
const j = await r.json(); const c = j.data?.user?.contributionsCollection;
if (!c) { console.log(JSON.stringify(j)); process.exit(1); }
console.log(c.totalCommitContributions, c.restrictedContributionsCount, c.hasAnyRestrictedContributions, c.contributionCalendar.totalContributions);
console.log(JSON.stringify(c.contributionCalendar.weeks.flatMap((w) => w.contributionDays).filter((d) => d.contributionCount).map((d) => [d.date, d.contributionCount])));
console.log(JSON.stringify(c.commitContributionsByRepository));
