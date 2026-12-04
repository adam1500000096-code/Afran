import {registerRoot, Composition} from 'remotion';
import {StoryVideo, storyDuration} from './StoryVideo';

const Root = () => (
  <Composition
    id="Story"
    component={StoryVideo}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={storyDuration()}
  />
);

registerRoot(Root);
