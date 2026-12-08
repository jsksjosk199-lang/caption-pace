export const SAMPLE_TRACKS = [
  {
    "name": "field-notes.srt",
    "text": "1\n00:00:00,500 --> 00:00:02,400\nThe lights come on at dusk.\n\n2\n00:00:02,455 --> 00:00:03,060\nWe follow the narrow stone path behind the greenhouse to the recording booth.\n\n3\n00:00:02,920 --> 00:00:04,200\nWait for the second bell.\n\n4\n00:00:06,000 --> 00:00:08,500\nThen start the field recorder.\n"
  },
  {
    "name": "field-notes.vtt",
    "text": "WEBVTT Field notes\n\nNOTE\nThis is a synthetic subtitle demonstration.\n\narrival\n00:00.500 --> 00:02.400 align:start\n天黑的时候，灯就亮了。\n\nwalk\n00:02.455 --> 00:03.060\n<v Guide>我们沿着温室后面的窄石板路，<br>走到录音室。\n\nbell\n00:02.920 --> 00:04.200\n听到第二声铃再开始。\n\nrecorder\n00:06.000 --> 00:08.500\n然后打开便携录音机。\n"
  }
];

export function guideExample(search) {
  const kind = new URLSearchParams(search).get("example");
  if (!Object.hasOwn(GUIDE_EXAMPLES, kind)) return null;
  return {kind, tracks: GUIDE_EXAMPLES[kind]};
}

// Keep this object as strict JSON so the guide builder can also use it
// for the downloadable subtitle files.
export const GUIDE_EXAMPLES = {
  "overlap": [
    {
      "name": "subtitle-overlap.srt",
      "text": "1\n00:00:00,000 --> 00:00:01,900\nWait at the gate.\n\n2\n00:00:01,760 --> 00:00:03,900\nI can see the bus.\n"
    },
    {
      "name": "subtitle-overlap.vtt",
      "text": "WEBVTT\n\n00:00.000 --> 00:01.900\n请在站台等我。\n\n00:01.760 --> 00:03.900\n我看到公交车了。\n"
    }
  ],
  "fixed": [
    {
      "name": "subtitle-fixed.srt",
      "text": "1\n00:00:00,000 --> 00:00:01,900\nWait at the gate.\n\n2\n00:00:02,000 --> 00:00:03,900\nI can see the bus.\n"
    },
    {
      "name": "subtitle-fixed.vtt",
      "text": "WEBVTT\n\n00:00.000 --> 00:01.900\n请在站台等我。\n\n00:02.000 --> 00:03.900\n我看到公交车了。\n"
    }
  ],
  "hour-width": [
    {
      "name": "webvtt-one-digit-hour.vtt",
      "text": "WEBVTT\n\n59:59.000 --> 1:00:01.500\nThe station clock strikes.\n\n1:00:01.000 --> 1:00:03.000\nThe night train arrives.\n"
    }
  ],
  "hour-width-padded": [
    {
      "name": "webvtt-padded-hour.vtt",
      "text": "WEBVTT\n\n59:59.000 --> 01:00:01.500\nThe station clock strikes.\n\n01:00:01.000 --> 01:00:03.000\nThe night train arrives.\n"
    }
  ]
};
