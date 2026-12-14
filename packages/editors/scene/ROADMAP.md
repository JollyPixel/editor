# @jolly-pixel/editor.scene: ROADMAP

## Script preview

Behaviors marked `@EditorPreview()` run in the viewport, with Play/Pause and
Stop in the top bar. What is still missing:

### Scripts it cannot run yet

- [ ] Scripts that import other scripts: the page refuses relative imports.
- [ ] Physics: rigid bodies are not simulated, so a dynamic body never falls
      and a kinematic one moves without pushing anything.

### Side effects

- [ ] Remove the actors a previewed script creates when the preview restarts
      or stops.
- [ ] Mute the audio a previewed script plays.
- [ ] Hold a selected actor that another actor's script moves.

### Time

- [ ] Drive shader `time` from the preview clock, so Pause and Stop reach
      shaders too.
- [ ] Step one frame while paused, change the speed, scrub back and forth.

### Visual aids

- [ ] Show a ghost of the actor at its saved pose while it moves.
- [ ] Draw the path a behavior follows, such as a platform's A and B.
- [ ] Let a behavior draw its own gizmos, as Godot's `@tool` scripts do.

### Performance

- [ ] Load TypeScript before the first preview, not when it starts.
- [ ] Limit the preview on large scenes, such as to the actors in view.
