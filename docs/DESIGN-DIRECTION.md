# For Engineers — design direction

Engineering An independent scientific workspace for engineers, with initial focus on renewable energy. Arabic-first and English, mobile-first, accessible and high-performance. Public identity must be independent; no partner names or confidential integration assets in public documentation.

## Experience
- Palette: midnight blue, graphite, steel, ice, electric blue, crimson. Blue → grey → red cinematic gradient. Never green as a brand accent. Accessible contrast, red reserved for danger in data semantics.
- Intro: original 18-second cinematic on every fresh home opening; particles, camera fly-through of energy infrastructure, technical overlays, title reveal, enter button. Skip immediately available, replay in settings, reduced-motion static path. No fabricated initialization percentages. Optional sound off by default. Never block auth or navigation on animation.
- Custom tactile buttons, touch and keyboard parity, press feedback, spatial transitions, dynamic data and meaningful motion; avoid hover-only interactions, layout shift and unnecessary motion.
- Research: ابحث يا مهندسنا / Engineer's Research Studio. Verified scholarly metadata, document-grounded conversations, project-linked runs and reproducible calculations; never invent citations. Model access via a server-only configured gateway.
- Engineering modules: Solar, Wind, Storage, Grid, Thermal, Atlas, Projects. Clearly label prototype vs implemented; educational estimates only until reviewed by qualified faculty.

## Seed
`src/engineering/models.ts` provides basic, deterministic, unit-labelled models, and `src/styles/identity.css` contains initial design tokens. These are starter pieces, not a complete app or engineering validation. Run `tsc src/engineering/models.ts --strict --target ES2022 --module commonjs --outDir .seed-build` then `node --test tests/models.test.cjs` from the seed directory. Integrate with the application test runner. No deployment, secrets or host integration are included.
