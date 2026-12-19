<script>
  import { themeCss } from "$lib/utils/themes.js";
</script>

<svelte:head>
  {@html `<style>${themeCss}</style>`}
</svelte:head>

<slot />
