<script>
  import { page } from "$app/stores";
</script>

<svelte:head>
  <title>{$page.status} — Jassim Abdul Latheef</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="err">
  <div>
    <span class="user">guest@jsm.sh</span><span class="dim">:~$</span>
    cd {$page.url.pathname}
  </div>
  <div>jsh: {$page.status}: {$page.error?.message ?? "something went wrong"}</div>
  <div class="dim">no such file or directory</div>
  <div class="back"><a href="/">cd ~ →</a></div>
</div>

<style>
  :global(html, body) {
    margin: 0;
    padding: 0;
  }
  .err {
    min-height: 100vh;
    box-sizing: border-box;
    padding: 40px 24px;
    background: var(--bg);
    color: var(--fg);
    font-family: "JetBrains Mono", monospace;
    font-size: 14px;
    line-height: 1.6;
  }
  .user {
    color: var(--accent);
    font-weight: 500;
  }
  .dim {
    color: var(--dim);
  }
  .back {
    margin-top: 16px;
  }
  a {
    color: var(--link);
    text-underline-offset: 3px;
  }
</style>
