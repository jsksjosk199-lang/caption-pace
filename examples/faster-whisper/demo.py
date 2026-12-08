"""Export invented faster-whisper Segments without loading or running a model."""

import argparse

from faster_whisper.transcribe import Segment

from export_segments import write_subtitles


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--adjusted", action="store_true")
    parser.add_argument("--output", default="review-input")
    args = parser.parse_args()
    times = ((0, 1.6), (1.7, 3.2)) if args.adjusted else ((0, .4), (.26, 3))
    texts = ("Keep the captions easy to read.", "Now check the timing.")
    segments = (
        Segment(id=number, seek=0, start=start, end=end, text=text,
                tokens=[], avg_logprob=0, compression_ratio=1, no_speech_prob=0,
                words=None, temperature=0)
        for number, ((start, end), text) in enumerate(zip(times, texts))
    )
    for file in write_subtitles(segments, args.output):
        print(file)


if __name__ == "__main__":
    main()
