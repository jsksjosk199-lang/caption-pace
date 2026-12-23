"""Optional yt-dlp postprocessor for local subtitle copies, run at before_dl."""

from pathlib import Path

from yt_dlp.postprocessor.common import PostProcessor

from ._caption_pace.cleaner import FORMATS, read_track, write_copies


class CaptionPacePP(PostProcessor):
    """Read only the subtitle sidecars registered by yt-dlp in the current job."""

    def run(self, info):
        if not (self.get_param("writesubtitles") or self.get_param("writeautomaticsub")):
            self.report_warning("Caption Pace needs --write-subs or --write-auto-subs.")
            return [], info
        tracks = info.get("requested_subtitles") or {}
        moves = info.get("__files_to_move") or {}
        for track in tracks.values():
            path = track.get("filepath")
            if not path:
                continue
            if not isinstance(path, str) or path not in moves:
                self.report_warning("Skipping an unregistered subtitle. Use CaptionPace:when=before_dl.")
                continue
            source = Path(path)
            if source.suffix.lower() not in (".vtt", ".srt"):
                self.report_warning("Caption Pace only reads VTT and SRT. Select --sub-format vtt/srt.")
                continue
            # yt-dlp may write the original to a temporary directory. Write
            # copies at its final subtitle destination, without queuing a move
            # that could later overwrite an existing transcript.
            target = Path(moves[path] or path)
            if target.suffix.lower() != source.suffix.lower() or source.is_symlink():
                self.report_warning("Skipping an unexpected subtitle path.")
                continue
            try:
                cleaned = read_track(source)
                # A separate subtitle path can be created later by yt-dlp's
                # move step. Our before_dl copies need the same directory now.
                target.parent.mkdir(parents=True, exist_ok=True)
                written = write_copies(cleaned, target, FORMATS)
            except (OSError, ValueError) as error:
                self.report_warning(f"Caption Pace skipped {source.name}: {error}")
                continue
            spaces = f"{cleaned.spacers} blank 10 ms screen(s) omitted, " if cleaned.spacers else ""
            self.to_screen(f"{source.name}: {cleaned.removed} lines removed, {spaces}"
                           f"{len(written)} clean copies in {target.parent}")
        # Delete nothing and do not replace the subtitles selected for embedding.
        return [], info
