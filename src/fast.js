// Files that stay on the game's own address: they arrive while people already play. Everything else is needed early and is also put on
// the fast free network (tools/cdn.mjs), which takes at most 50 MB per version.
export const OWN = /^(voice\/|thumb\/|tex\/|people\/.*\.webp$|sky\/(?!sunset)|(m\/)?v\/(?!ferrari\.|\w+_lod\.)\w+\.glb|index\.html$|raipur\.html$)/;
