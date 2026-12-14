# @jolly-pixel/editor.scene: ROADMAP

## Script preview

Behaviors marked `@EditorPreview()` run in the viewport, with Play/Pause and
Stop in the top bar. What is still missing:

### Side effects

- [ ] Remove the actors a previewed script creates when the preview restarts
      or stops.
- [ ] Mute the audio a previewed script plays.
- [ ] Hold a selected actor that another actor's script moves.

### Time

- [ ] Drive shader `time` from the preview clock, so Pause and Stop reach
      shaders too.
- [ ] Step one frame while paused, change the speed, scrub back and forth.

### Performance

- [ ] Load TypeScript before the first preview, not when it starts.
