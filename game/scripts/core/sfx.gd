extends Node
## Prosedürel ses efektleri (ses dosyası gerekmez, lisans sorunu yoktur).

var sounds: Dictionary = {}
var players: Array = []
var idx: int = 0
var enabled: bool = true
const RATE: int = 22050

func _ready() -> void:
	for i in 10:
		var p: AudioStreamPlayer = AudioStreamPlayer.new()
		add_child(p)
		players.append(p)
	sounds["chop"] = _chop()
	sounds["pickup"] = _sweep(420.0, 880.0, 0.09, 0.45)
	sounds["drop"] = _sweep(700.0, 320.0, 0.09, 0.4)
	sounds["coin"] = _two_tone(988.0, 1319.0, 0.07, 0.35)
	sounds["cash"] = _two_tone(1319.0, 1760.0, 0.1, 0.4)
	sounds["unlock"] = _arpeggio([523.0, 659.0, 784.0, 1047.0], 0.09, 0.4)
	sounds["build"] = _chop()
	sounds["click"] = _sweep(660.0, 760.0, 0.04, 0.3)
	sounds["fall"] = _sweep(220.0, 70.0, 0.35, 0.5)
	sounds["upgrade"] = _arpeggio([392.0, 523.0, 659.0], 0.08, 0.4)

func play(sound_name: String, pitch: float = 1.0, volume_db: float = 0.0) -> void:
	if not enabled or not sounds.has(sound_name):
		return
	var p: AudioStreamPlayer = players[idx]
	idx = (idx + 1) % players.size()
	p.stream = sounds[sound_name]
	p.pitch_scale = pitch
	p.volume_db = volume_db
	p.play()

func _wav(samples: PackedFloat32Array) -> AudioStreamWAV:
	var w: AudioStreamWAV = AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	var bytes: PackedByteArray = PackedByteArray()
	bytes.resize(samples.size() * 2)
	for i in samples.size():
		bytes.encode_s16(i * 2, int(clampf(samples[i], -1.0, 1.0) * 32000.0))
	w.data = bytes
	return w

func _sweep(f0: float, f1: float, dur: float, amp: float) -> AudioStreamWAV:
	var n: int = int(dur * RATE)
	var s: PackedFloat32Array = PackedFloat32Array()
	s.resize(n)
	var phase: float = 0.0
	for i in n:
		var t: float = float(i) / float(n)
		var f: float = lerpf(f0, f1, t)
		phase += TAU * f / float(RATE)
		s[i] = sin(phase) * amp * pow(1.0 - t, 1.5)
	return _wav(s)

func _two_tone(fa: float, fb: float, each: float, amp: float) -> AudioStreamWAV:
	var n1: int = int(each * RATE)
	var n: int = n1 * 3
	var s: PackedFloat32Array = PackedFloat32Array()
	s.resize(n)
	for i in n:
		var f: float = fa if i < n1 else fb
		var local_t: float = float(i if i < n1 else i - n1) / float(n1 * 2)
		s[i] = sin(TAU * f * float(i) / float(RATE)) * amp * exp(-local_t * 4.0)
	return _wav(s)

func _arpeggio(freqs: Array, each: float, amp: float) -> AudioStreamWAV:
	var n1: int = int(each * RATE)
	var n: int = n1 * (freqs.size() + 1)
	var s: PackedFloat32Array = PackedFloat32Array()
	s.resize(n)
	for k in freqs.size():
		for i in n1 * 2:
			var pos: int = k * n1 + i
			if pos >= n:
				break
			var t: float = float(i) / float(n1 * 2)
			s[pos] += sin(TAU * float(freqs[k]) * float(i) / float(RATE)) * amp * exp(-t * 3.0)
	return _wav(s)

func _chop() -> AudioStreamWAV:
	var n: int = int(0.16 * RATE)
	var s: PackedFloat32Array = PackedFloat32Array()
	s.resize(n)
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 1234
	var lp: float = 0.0
	for i in n:
		var t: float = float(i) / float(n)
		lp = lerpf(lp, rng.randf_range(-1.0, 1.0), 0.35)
		s[i] = (lp * 0.9 + sin(TAU * 150.0 * float(i) / float(RATE)) * 0.6) * exp(-t * 9.0) * 0.6
	return _wav(s)
