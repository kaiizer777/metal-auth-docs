import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const CUSTOM_SENDER = `use std::sync::Arc;
use async_trait::async_trait;
use metal_auth::email::{
    DynError, EmailSender, PasswordResetEmailPayload, VerificationEmailPayload,
};

struct MyEmailSender;

#[async_trait]
impl EmailSender for MyEmailSender {
    async fn send_verification_email(
        &self,
        payload: VerificationEmailPayload,
    ) -> Result<(), DynError> {
        let _ = (&payload.to, &payload.url);
        Ok(())
    }

    async fn send_password_reset_email(
        &self,
        payload: PasswordResetEmailPayload,
    ) -> Result<(), DynError> {
        let _ = (&payload.to, &payload.url);
        Ok(())
    }
}

fn build_sender() -> Arc<dyn EmailSender> {
    Arc::new(MyEmailSender)
}`;

const OUTBOX_CONFIG = `use std::time::Duration;
use metal_auth::email::OutboxWorkerConfig;

fn worker_config() -> OutboxWorkerConfig {
    OutboxWorkerConfig::default()
        .with_lease_duration(Duration::from_secs(300))
        .with_sent_retention(Duration::from_secs(86_400))
}`;

const DISPATCHER_WIRING = `use std::sync::Arc;
use metal_auth::email::{EmailDispatcher, SharedEmailSender};
use metal_auth::{Auth, Config};

async fn wire_dispatcher(
    cfg: Config,
    sender: SharedEmailSender,
) -> Result<Auth, metal_auth::AppError> {
    let dispatcher = EmailDispatcher::new(Some(sender), cfg.email_dispatch_timeout)
        .with_base_url(&cfg.base_url)
        .with_outbox_config(&cfg);
    Auth::with_dispatcher(cfg, Arc::new(dispatcher)).await
}`;

const NOOP_AND_DISPATCHER = `use std::sync::Arc;
use metal_auth::email::{EmailSender, NoopEmailSender, SharedEmailSender};
use metal_auth::{Auth, Config};

fn noop_sender() -> SharedEmailSender {
    let sender: Arc<dyn EmailSender> = Arc::new(NoopEmailSender);
    sender
}

async fn wire_auth(cfg: Config) -> Result<Auth, metal_auth::AppError> {
    let sender = noop_sender();
    Auth::with_email_sender(cfg, sender).await
}`;

const OUTBOX_WORKER_USAGE = `use std::sync::Arc;
use std::time::Duration;
use metal_auth::db::{DatabaseStore, OutboxStore};
use metal_auth::email::{
    OutboxWorkerConfig, SharedEmailSender, process_outbox_batch, run_outbox_worker,
    run_outbox_worker_until,
};
use tokio::sync::{Notify, watch};

async fn start_worker(
    store: Arc<dyn DatabaseStore>,
    outbox: &dyn OutboxStore,
    sender: SharedEmailSender,
    cfg: OutboxWorkerConfig,
    notify: Arc<Notify>,
    shutdown_rx: watch::Receiver<bool>,
) {
    let timeout = Duration::from_secs(30);
    let sender_opt = Some(Arc::clone(&sender));

    // Process a single batch on demand
    let _processed = process_outbox_batch(outbox, &sender_opt, timeout, &cfg).await;

    // Or run continuously until a shutdown signal is sent
    tokio::spawn(run_outbox_worker_until(
        Arc::clone(&store),
        sender_opt.clone(),
        timeout,
        cfg.clone(),
        Arc::clone(&notify),
        shutdown_rx,
    ));

    // Or run indefinitely without a shutdown receiver
    let _handle = tokio::spawn(run_outbox_worker(store, sender_opt, timeout, cfg, notify));
}`;

export default function EmailHooksPage() {
  return (
    <div>
      <PageHeader
        kicker="Authentication"
        title="Email hooks"
        lede="Implementing EmailSender, wiring NoopEmailSender or EmailDispatcher, and configuring the outbox worker."
      />
      <Section title="The EmailSender trait">
        <p>
          <code>EmailSender</code> is an async trait (<code>Send + Sync</code>)
          with two methods: <code>send_verification_email</code> and{" "}
          <code>send_password_reset_email</code>. Pass it to{" "}
          <code>Auth::with_email_sender(cfg, sender)</code> as a{" "}
          <code>SharedEmailSender</code> (<code>Arc&lt;dyn EmailSender&gt;</code>).
        </p>
        <Code code={CUSTOM_SENDER} lang="rust" />
        <Callout title="Keep secrets out of errors">
          <p>
            Implementations must never embed tokens, URLs, or recipients in
            returned <code>DynError</code> values. As a backstop,{" "}
            <code>sanitize_sender_error</code> and{" "}
            <code>sanitize_error_str</code> redact <code>token=</code>{" "}
            assignments and JSON <code>&quot;token&quot;</code> pairs before
            logging or persisting to the outbox <code>error_log</code>.
          </p>
        </Callout>
      </Section>
      <Section title="NoopEmailSender and EmailDispatcher">
        <KeyTable
          rows={[
            ["NoopEmailSender", "Built-in EmailSender that drops all payloads and returns Ok(()). Useful for local tests."],
            ["EmailDispatcher", "Coordinates token/URL construction and dispatches payloads to the configured sender or outbox."],
            ["SharedEmailSender", "Type alias for Arc<dyn EmailSender>."],
          ]}
        />
        <p>
          To control the dispatcher yourself, build it explicitly and pass it to{" "}
          <code>Auth::with_dispatcher</code>:
        </p>
        <Code
          tabs={[
            { label: "Noop", lang: "rust", code: NOOP_AND_DISPATCHER },
            {
              label: "Dispatcher wiring",
              lang: "rust",
              code: DISPATCHER_WIRING,
            },
          ]}
        />
        <Callout variant="info" title="Postgres keeps an injected dispatcher's defaults">
          <p>
            <code>AppState</code> re-applies <code>with_outbox_config</code> only
            for injected dispatchers on non-Postgres backends. On Postgres, call{" "}
            <code>.with_outbox_config(&amp;cfg)</code> yourself (as above) or the
            outbox worker keeps <code>OutboxWorkerConfig::default()</code>.
          </p>
        </Callout>
      </Section>
      <Section title="OutboxWorkerConfig">
        <p>
          <code>OutboxWorkerConfig</code> controls polling, batching, retries,
          backoff, lease duration, and retention for the background outbox
          worker. It implements <code>Default</code> and{" "}
          <code>From&lt;&amp;Config&gt;</code>.
        </p>
        <KeyTable
          rows={[
            ["poll_interval", "Duration between outbox table polls when idle."],
            ["batch_size", "Maximum number of queued emails claimed per batch."],
            ["max_retries", "Maximum delivery attempts before marking a job failed."],
            ["initial_backoff", "Initial retry delay after a failed delivery attempt."],
            ["max_backoff", "Upper bound for exponential retry backoff."],
            ["lease_duration", "How long a claimed outbox row is leased to a worker."],
            ["sent_retention", "How long completed outbox rows are retained before cleanup."],
          ]}
        />
        <Code code={OUTBOX_CONFIG} lang="rust" />
      </Section>
      <Section title="Outbox environment variables">
        <p>
          <code>Config</code> reads these and <code>From&lt;&amp;Config&gt;</code>{" "}
          copies them into <code>OutboxWorkerConfig</code>.
        </p>
        <KeyTable
          rows={[
            ["EMAIL_DISPATCH_TIMEOUT_SECS", "Per-email send timeout. Default 10."],
            [
              "ASYNC_EMAIL_DISPATCH",
              "Must be true. false is a startup config error; the inline dispatch path no longer exists.",
            ],
            ["OUTBOX_POLL_INTERVAL_MS", "Idle poll interval. Default 1000."],
            ["OUTBOX_BATCH_SIZE", "Rows claimed per batch. Default 50."],
            [
              "OUTBOX_MAX_RETRIES",
              "Delivery attempts before a row is marked failed. Default 5.",
            ],
            ["OUTBOX_INITIAL_BACKOFF_SECS", "First retry delay. Default 1."],
            ["OUTBOX_MAX_BACKOFF_SECS", "Retry backoff cap. Default 300."],
            [
              "OUTBOX_SENT_RETENTION_SECS",
              "How long sent rows are kept before cleanup. Default 604800 (7 days).",
            ],
          ]}
        />
      </Section>
      <Section title="Running the outbox worker">
        <p>
          Drive outbox delivery with <code>run_outbox_worker</code>,{" "}
          <code>run_outbox_worker_until</code> (for graceful shutdown), or{" "}
          <code>process_outbox_batch</code> (for single-batch execution in tests
          or cron jobs).
        </p>
        <Code code={OUTBOX_WORKER_USAGE} lang="rust" />
      </Section>
    </div>
  );
}
