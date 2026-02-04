import { NativeModulesStatic } from 'react-native';

declare module 'react-native' {
  interface NativeModulesStatic {
    RoadcamBackgroundRecorder?: {
      start(outputPath: string): Promise<void>;
      stop(): Promise<void>;
    };
  }
}


