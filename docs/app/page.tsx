import Link from "next/link";

export default function Home() {
  return (
    <main className="landing">
      <nav className="topbar" aria-label="Main navigation">
        <Link href="/" className="brand">
          a13n / claw
        </Link>
        <div className="nav-links">
          <Link href="/docs/">Documentation</Link>
          <a href="https://github.com/Wh1isper/a13n-claw">GitHub ↗</a>
        </div>
      </nav>

      <section className="hero">
        <p className="eyebrow">A13n Service App · Self-hosted · Open source</p>
        <h1>
          Always-on assistants
          <br />
          built on A13n Service.
        </h1>
        <p className="lede">
          Connect Feishu/Lark, GitHub, cron schedules, and HTTP input to a
          persistent Main Thread with a shared sandbox, memory, and asynchronous
          workers—operated directly in A13n Console.
        </p>
        <div className="actions">
          <Link href="/docs/getting-started/" className="primary">
            Get started
          </Link>
          <Link href="/docs/">Read the documentation</Link>
          <a href="https://github.com/Wh1isper/a13n-claw">
            Explore on GitHub ↗
          </a>
        </div>
      </section>

      <section className="showcase" aria-label="Console preview">
        <img
          src="/images/claw-overview.jpg"
          alt="A13n Console showing a Claw overview with Main status, unread Inbox count, and recent deliveries from Feishu/Lark, GitHub, workers, and schedules."
          width={2880}
          height={1720}
        />
      </section>

      <section className="cards" aria-label="Core capabilities">
        <article>
          <h2>Durable Inbox, one Main Thread</h2>
          <p>
            Messages from Feishu/Lark, GitHub, schedules, and API calls land in
            PostgreSQL with deduplication and explicit read tracking. Main opens
            the items it chooses and delegates heavy tasks to async Worker
            Threads.
          </p>
        </article>
        <article>
          <h2>Shared Project resources</h2>
          <p>
            Main and its workers share a persistent Environment with official{" "}
            <code>gh</code> and <code>lark-cli</code> binaries, a dedicated
            Memory Space, optional Browser access, and Controlled HTTPS Egress
            for platform credentials.
          </p>
        </article>
        <article>
          <h2>Native Console observability</h2>
          <p>
            Manage multiple Claws per workspace, inspect deliveries, connectors,
            and cron occurrences, and jump directly to the underlying Service
            Thread, Run, Trace, and Usage views.
          </p>
        </article>
      </section>

      <footer>
        BSD-3-Clause · Built on{" "}
        <a href="https://github.com/converge-ai-labs/agent-foundation">
          A13n Service
        </a>{" "}
        · Maintained by Wh1isper
      </footer>
    </main>
  );
}
