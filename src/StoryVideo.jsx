import {AbsoluteFill, Audio, staticFile, useCurrentFrame,
        useVideoConfig, interpolate, spring} from 'remotion';
import {story} from './stories/story2';

export const storyDuration = () =>
  story.scenes.reduce((a, s) => a + s.duration * 30, 0);

export const StoryVideo = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  let start = 0;
  const scenes = story.scenes.map(s => {
    const sc = {...s, start, dur: s.duration * 30};
    start += s.duration * 30;
    return sc;
  });

  const current = scenes.find(s => frame >= s.start && frame < s.start + s.dur)
    || scenes[scenes.length - 1];
  const local = frame - current.start;

  const opacity = interpolate(local, [0, 12, current.dur - 12, current.dur],
    [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  const pop = spring({frame: local, fps, config: {damping: 12}});
  const emojiScale = interpolate(pop, [0, 1], [0.3, 1]);

  // Strong attention hook: first scene text pulses
  const hookPulse = current.emoji === "🤯"
    ? 1 + Math.sin(frame / 4) * 0.05
    : 1;

  return (
    <AbsoluteFill style={{
      background: `linear-gradient(160deg, ${current.bg[0]}, ${current.bg[1]})`,
      opacity, justifyContent: 'center', alignItems: 'center'
    }}>
      {story.audio && <Audio src={staticFile(story.audio)} />}

      <div style={{
        fontSize: 220, transform: `scale(${emojiScale * hookPulse})`,
        marginBottom: 60, filter: 'drop-shadow(0 20px 30px rgba(0,0,0,0.4))'
      }}>{current.emoji}</div>

      <div style={{
        fontSize: 58, color: '#fff', textAlign: 'center',
        maxWidth: 900, padding: '0 40px', lineHeight: 1.5,
        fontFamily: 'Arial, sans-serif', fontWeight: 'bold',
        textShadow: '0 4px 12px rgba(0,0,0,0.5)',
        transform: `translateY(${interpolate(local, [0, 15], [40, 0], {extrapolateRight: 'clamp'})}px)`
      }}>{current.text}</div>

      <div style={{
        position: 'absolute', bottom: 120, fontSize: 34,
        color: 'rgba(255,255,255,0.85)', fontFamily: 'Arial'
      }}>🤔 Did You Know?</div>
    </AbsoluteFill>
  );
};
