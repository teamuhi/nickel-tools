// Instagram and TikTok panels use yt-dlp's shared media extraction and the
// same native download queue as YouTube.
(() => {
  const INSTAGRAM_RE = /^https?:\/\/(?:[\w-]+\.)?instagram\.com\/(?:p|reel|reels|tv)\//i;
  const TIKTOK_RE = /^https?:\/\/(?:[\w-]+\.)?tiktok\.com\/(?:@[^/?#]+\/video\/\d+|t\/[\w-]+)/i;

  function createPanel(name, hostRe, titleId, channelId, contentId, resolutionId, audioId, watermarkId) {
    const el = {
      panel: $(name + '-panel'),
      content: $(contentId),
      title: $(titleId),
      channel: $(channelId),
      resolution: $(resolutionId),
      audio: audioId ? $(audioId) : null,
      watermark: watermarkId ? $(watermarkId) : null,
    };
    let info = null;

    function populate(data) {
      info = data;
      el.title.textContent = data.title || '';
      el.channel.textContent = data.channel || '';
      el.resolution.replaceChildren();
      const qualities = data.video_qualities || [];
      (qualities.length ? qualities : [{ height: 0, fps: 0, id: 'best' }]).forEach((q) => {
        const label = q.height ? q.height + 'p' + (q.fps === 60 ? '60' : '') : 'Original';
        el.resolution.appendChild(new Option(label, q.height ? String(q.height) : 'best'));
      });
      el.content.classList.remove('hidden');
    }

    return {
      el: el.panel,
      hint: 'Open an ' + (name === 'instagram' ? 'Instagram post or reel' : 'TikTok video') + '.',
      loadingText: 'Loading ' + name + ' media\u2026',
      accepts(url) { return hostRe.test(url); },
      load(url) {
        el.content.classList.add('hidden');
        return send({ type: 'formats', url }).then((data) => {
          if (!data || data.ok === false) throw data || new Error('Could not read media');
          populate(data);
        });
      },
      output() {
        return { label: 'MP4', ext: '.mp4', hint: name === 'tiktok'
          ? (el.watermark.checked ? 'Best effort: remove TikTok watermark.' : 'Keep original watermark.')
          : (el.audio.checked ? 'Video with audio.' : 'Video only, no audio.') };
      },
      payload() {
        return {
          mode: 'mp4',
          quality: el.resolution.value,
          codec: 'h264',
          container: 'mp4',
          withAudio: name === 'instagram' ? el.audio.checked : true,
          title: el.title.textContent,
          source: name,
          social: { watermark: name === 'tiktok' ? el.watermark.checked : false },
        };
      },
      getInfo() { return info; },
    };
  }

  panels.instagram = createPanel('instagram', INSTAGRAM_RE, 'instagram-title', 'instagram-channel', 'instagram-content', 'instagram-resolution', 'instagram-audio');
  panels.tiktok = createPanel('tiktok', TIKTOK_RE, 'tiktok-title', 'tiktok-channel', 'tiktok-content', 'tiktok-resolution', null, 'tiktok-watermark');
})();
